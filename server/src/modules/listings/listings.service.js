// Listing queries and rules. No req/res in here.
const Listing = require("./listing.model");
const Review = require("../reviews/review.model");
const Booking = require("../bookings/booking.model");
const BookingNight = require("../bookings/bookingNight.model");
const User = require("../users/user.model");
const ExpressError = require("../../utils/ExpressError");
const { geocode } = require("../../services/geocode");
const { saveImages, removeImage } = require("../../services/storage");
const { startOfTodayUTC } = require("../bookings/booking.rules");
const { hasCompletedStay } = require("../reviews/reviews.service");
const { didYouMean } = require("./suggest");

const MAP_LIMIT = 300;

const coversOf = (l) => (l.images && l.images.length ? l.images : l.image && l.image.url ? [l.image] : []);

let vocabCache = { at: 0, words: [] };
// Words visitors might be searching for (places, countries, categories), cached for 10 minutes.
async function searchVocabulary() {
    if (Date.now() - vocabCache.at < 10 * 60 * 1000) return vocabCache.words;
    const [row] = await Listing.aggregate([
        { $group: { _id: null, loc: { $addToSet: "$location" }, country: { $addToSet: "$country" }, title: { $addToSet: "$title" } } },
    ]);
    const phrases = row ? [...row.loc, ...row.country, ...row.title] : [];
    const words = new Set([...Listing.CATEGORIES]);
    for (const p of phrases) for (const w of String(p).split(/[\s,/-]+/)) if (w.length >= 3) words.add(w);
    vocabCache = { at: Date.now(), words: [...words] };
    return vocabCache.words;
}

const notFound = () => new ExpressError(404, "That listing does not exist.");
const TOP_RATED = { avgRating: -1, reviewCount: -1, createdAt: -1, _id: -1 };

const takenDuring = (stay) => BookingNight.distinct("listing", { night: { $gte: stay.checkIn, $lt: stay.checkOut } });

async function homeData() {
    const [featured, latest, categoryCounts, totals, ratingAgg] = await Promise.all([
        Listing.find().sort(TOP_RATED).limit(6).lean(),
        Listing.find().sort({ createdAt: -1, _id: -1 }).limit(3).lean(),
        Listing.aggregate([{ $group: { _id: "$category", count: { $sum: 1 } } }]),
        Listing.aggregate([{ $group: { _id: null, listings: { $sum: 1 }, countries: { $addToSet: "$country" } } }]),
        Listing.aggregate([{ $match: { reviewCount: { $gt: 0 } } }, { $group: { _id: null, avg: { $avg: "$avgRating" } } }]),
    ]);
    return {
        featured,
        latest,
        counts: Object.fromEntries(categoryCounts.map((x) => [x._id, x.count])),
        stats: {
            listings: totals[0] ? totals[0].listings : 0,
            countries: totals[0] ? totals[0].countries.length : 0,
            rating: ratingAgg[0] ? Math.round(ratingAgg[0].avg * 10) / 10 : null,
        },
    };
}

// Dates in a search hide stays that are booked on any of those nights.
async function availabilityFilter(filter, stay) {
    const dbFilter = { ...filter };
    if (stay) {
        const taken = await takenDuring(stay);
        if (taken.length) dbFilter._id = { $nin: taken };
    }
    return dbFilter;
}

const countMatching = (dbFilter) => Listing.countDocuments(dbFilter);
const findPage = (dbFilter, sort, skip, limit) => Listing.find(dbFilter).sort(sort).skip(skip).limit(limit).lean();

// For an empty result: a spelling suggestion and some popular stays.
async function emptySearchHelp(q) {
    return {
        suggestion: q ? didYouMean(q, await searchVocabulary()) : null,
        popular: await Listing.find().sort({ avgRating: -1, reviewCount: -1, _id: -1 }).limit(4).lean(),
    };
}

async function mapDocs(filter, stay, bbox) {
    const q = await availabilityFilter({ ...filter, "geometry.coordinates": { $exists: true } }, stay);
    if (bbox !== undefined) {
        const parts = bbox.split(",").map(Number);
        const [w, s, e, n] = parts;
        const ok = parts.length === 4 && parts.every(Number.isFinite) && s >= -90 && n <= 90 && w >= -180 && e <= 180 && s < n && w < e;
        if (!ok) throw new ExpressError(400, "bbox must be west,south,east,north in valid degrees.");
        q.geometry = { $geoWithin: { $box: [[w, s], [e, n]] } };
    }
    const docs = await Listing.find(q)
        .select("title price currency image location country avgRating reviewCount geometry")
        .limit(MAP_LIMIT + 1)
        .lean();
    return { docs: docs.slice(0, MAP_LIMIT), truncated: docs.length > MAP_LIMIT };
}

// Everything the listing page needs, from the point of view of `user` (may be undefined).
async function detail(id, user) {
    const listing = await Listing.findById(id).populate("owner", "username displayName bio avatar createdAt emailVerified").lean();
    if (!listing) throw notFound();

    const reviews = await Review.find({ listing: listing._id })
        .sort({ createdAt: -1 })
        .populate("author", "username displayName avatar")
        .lean();
    const histogram = [0, 0, 0, 0, 0, 0]; // index = stars
    reviews.forEach((r) => (histogram[r.rating] += 1));

    const today = startOfTodayUTC();
    const upcoming = await Booking.find({ listing: listing._id, status: "confirmed", checkOut: { $gt: today } })
        .select("checkIn checkOut guest")
        .populate("guest", "username displayName avatar")
        .sort({ checkIn: 1 })
        .lean();

    const isOwner = Boolean(user && listing.owner && String(listing.owner._id) === String(user._id));
    const isFavourite = Boolean(user && (user.favourites || []).map(String).includes(String(listing._id)));
    const myReview = user ? reviews.find((r) => r.author && String(r.author._id) === String(user._id)) : null;

    // Reviews are only open to guests whose stay has finished.
    let reviewState = "login";
    if (user) {
        if (isOwner) reviewState = "owner";
        else if (myReview) reviewState = "reviewed";
        else reviewState = (await hasCompletedStay(listing._id, user._id)) ? "eligible" : "not-eligible";
    }

    const hostListingCount = listing.owner ? await Listing.countDocuments({ owner: listing.owner._id }) : 0;
    return { listing, gallery: coversOf(listing), reviews, histogram, upcoming, today, isOwner, isFavourite, myReview, reviewState, hostListingCount };
}

async function findOrFail(id, { lean = false } = {}) {
    const query = Listing.findById(id);
    const listing = await (lean ? query.lean() : query);
    if (!listing) throw notFound();
    return listing;
}

// The photos a listing already has (un-migrated listings only have the single `image` field).
function existingImages(listing) {
    if (listing.images && listing.images.length) return listing.images.map((i) => ({ url: i.url, filename: i.filename, credit: i.credit, creditUrl: i.creditUrl }));
    const { image } = listing;
    return image && image.url && image.url !== Listing.DEFAULT_IMAGE ? [{ url: image.url, filename: image.filename }] : [];
}

async function assertImageLimit(count, uploaded, message) {
    if (count <= Listing.MAX_IMAGES) return;
    await Promise.all(uploaded.map(removeImage));
    throw new ExpressError(400, message);
}

async function create(data, files, ownerId) {
    await assertRoom(ownerId);
    const uploaded = await saveImages(files);
    const images = [...uploaded];
    if (data.image && data.image.url) images.push({ url: data.image.url });
    await assertImageLimit(images.length, uploaded, `A listing can have at most ${Listing.MAX_IMAGES} images.`);

    const { image, removeImages, coverIndex, ...fields } = data;
    const listing = new Listing({ ...fields, images, owner: ownerId });
    if (!images.length) listing.image = { url: Listing.DEFAULT_IMAGE };
    const geometry = await geocode(`${data.location}, ${data.country}`);
    if (geometry) listing.geometry = geometry;
    await listing.save();
    return listing;
}

const MAX_PER_HOST = 50;
async function assertRoom(ownerId) {
    if ((await Listing.countDocuments({ owner: ownerId })) >= MAX_PER_HOST) {
        throw new ExpressError(409, `You can have at most ${MAX_PER_HOST} listings. Delete one first.`);
    }
}

async function update(id, data, files) {
    const listing = await findOrFail(id);
    const placeChanged = data.location !== listing.location || data.country !== listing.country;

    const existing = existingImages(listing);
    const removeSet = new Set(data.removeImages || []);
    const removed = existing.filter((_, i) => removeSet.has(i));
    let kept = existing.filter((_, i) => !removeSet.has(i));
    if (data.coverIndex !== undefined && !removeSet.has(data.coverIndex) && existing[data.coverIndex]) {
        const cover = existing[data.coverIndex];
        kept = [cover, ...kept.filter((k) => k !== cover)];
    }

    const uploaded = await saveImages(files);
    const added = [...uploaded];
    if (data.image && data.image.url && !kept.some((k) => k.url === data.image.url)) added.push({ url: data.image.url });
    const all = [...kept, ...added];
    await assertImageLimit(all.length, uploaded, `A listing can have at most ${Listing.MAX_IMAGES} images (you have ${all.length}).`);

    const { title, description, price, currency, location, country, category, maxGuests, amenities } = data;
    listing.set({ title, description, price, currency, location, country, category, maxGuests, amenities });
    listing.images = all;
    if (!all.length) listing.image = { url: Listing.DEFAULT_IMAGE };

    if (placeChanged || !listing.geometry || !listing.geometry.coordinates) {
        const geometry = await geocode(`${data.location}, ${data.country}`);
        if (geometry) listing.geometry = geometry;
    }
    await listing.save();
    await Promise.all(removed.map(removeImage));
    return listing;
}

// Removes the listing with its reviews, bookings, photos and favourite entries. Refused while
// guests are still due, because their bookings would disappear with it.
async function remove(id) {
    const due = await Booking.countDocuments({ listing: id, status: "confirmed", checkOut: { $gt: startOfTodayUTC() } });
    if (due) throw new ExpressError(409, `This stay has ${due} upcoming booking(s). Cancel them first.`);
    const listing = await Listing.findByIdAndDelete(id);
    if (!listing) throw notFound();
    const files = new Map();
    [...(listing.images || []), listing.image].forEach((i) => i && i.filename && files.set(i.filename, i));
    await Promise.all([
        Review.deleteMany({ listing: listing._id }),
        Booking.deleteMany({ listing: listing._id }),
        BookingNight.deleteMany({ listing: listing._id }),
        User.updateMany({ favourites: listing._id }, { $pull: { favourites: listing._id } }),
        ...[...files.values()].map(removeImage),
    ]);
}

const sitemapEntries = () => Listing.find().select("updatedAt").lean();

module.exports = {
    homeData,
    availabilityFilter,
    countMatching,
    findPage,
    emptySearchHelp,
    mapDocs,
    detail,
    findOrFail,
    existingImages,
    create,
    update,
    remove,
    sitemapEntries,
};
