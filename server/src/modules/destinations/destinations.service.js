// Destination discovery: search, filters, details, saved places and traveller reviews.
const AttractionRating = require("./attractionRating.model");
const { Report } = require("../community/social.models");
const { saveImages, removeImage } = require("../../services/storage");
const countryCurrency = require("../tools/countryCurrency");
const Destination = require("./destination.model");
const DestinationReview = require("./destinationReview.model");
const Listing = require("../listings/listing.model");
const User = require("../users/user.model");
const ExpressError = require("../../utils/ExpressError");
const { escapeRegex } = require("../listings/search");

const SORTS = {
    popular: { rank: 1, name: 1 },
    rating: { avgRating: -1, reviewCount: -1, name: 1 },
    cost_asc: { avgDailyCost: 1, name: 1 },
    cost_desc: { avgDailyCost: -1, name: 1 },
    name: { name: 1 },
    newest: { createdAt: -1, name: 1 },
};
const SEASONS = { "dec-feb": [12, 1, 2], "mar-may": [3, 4, 5], "jun-aug": [6, 7, 8], "sep-nov": [9, 10, 11] };

const savedSet = (user) => new Set(((user && user.savedDestinations) || []).map(String));

const card = (d, saved) => ({
    slug: d.slug,
    name: d.name,
    coordinates: d.geometry?.coordinates?.length ? [...d.geometry.coordinates] : null,
    city: d.city || null,
    country: d.country,
    region: d.region,
    image: d.images[0] ? d.images[0].url : null,
    tags: d.tags,
    bestMonths: d.bestMonths,
    avgDailyCost: d.avgDailyCost,
    currency: d.currency,
    rating: d.reviewCount ? d.avgRating : null,
    reviewCount: d.reviewCount || 0,
    saved: saved.has(String(d._id)),
});

const textMatch = (q) => {
    const rx = new RegExp(escapeRegex(q), "i");
    return [{ name: rx }, { city: rx }, { country: rx }, { region: rx }, { tags: rx }, { "attractions.name": rx }];
};

function toFilter({ q, tag, country, month, season, maxCost, minRating }) {
    const filter = {};
    if (q) filter.$or = textMatch(q);
    if (tag) filter.tags = tag;
    if (country) filter.country = country;
    if (month) filter.bestMonths = month;
    else if (season) filter.bestMonths = { $in: SEASONS[season] };
    if (maxCost) filter.avgDailyCost = { $lte: maxCost };
    if (minRating) filter.avgRating = { $gte: minRating };
    return filter;
}

async function list(query, user) {
    const filter = toFilter(query);
    const total = await Destination.countDocuments(filter);
    const pages = Math.max(1, Math.ceil(total / query.limit));
    const page = Math.min(query.page, pages);
    const [docs, tags, countries] = await Promise.all([
        Destination.find(filter)
            .sort({ ...SORTS[query.sort], _id: 1 })
            .skip((page - 1) * query.limit)
            .limit(query.limit)
            .lean(),
        Destination.distinct("tags"),
        Destination.distinct("country"),
    ]);
    const saved = savedSet(user);
    return { destinations: docs.map((d) => card(d, saved)), total, page, pages, tags: tags.sort(), countries: countries.sort() };
}

// Autocomplete: places first, then matching countries.
async function suggest(q) {
    if (q.length < 2) return [];
    const rx = new RegExp(`(^|\\s)${escapeRegex(q)}`, "i");
    const [places, countries] = await Promise.all([
        Destination.find({ $or: [{ name: rx }, { city: rx }] }).sort({ rank: 1 }).limit(6).select("slug name country").lean(),
        Destination.distinct("country", { country: rx }),
    ]);
    return [
        ...places.map((d) => ({ type: "destination", label: d.name, detail: d.country, slug: d.slug })),
        ...countries.sort().slice(0, 3).map((c) => ({ type: "country", label: c, detail: "Country" })),
    ];
}

const findBySlug = async (slug) => {
    const d = await Destination.findOne({ slug }).lean();
    if (!d) throw new ExpressError(404, "That destination does not exist.");
    return d;
};

// Great-circle distance in km between [lng, lat] points.
function distanceKm(a, b) {
    const rad = (x) => (x * Math.PI) / 180;
    const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
    return Math.round(12742 * Math.asin(Math.sqrt(h)));
}

const point = (p) => ({ name: p.name, note: p.note, coordinates: p.geometry ? p.geometry.coordinates : null });

async function detail(slug, user) {
    const d = await findBySlug(slug);
    const here = d.geometry ? d.geometry.coordinates : null;
    const mine = user ? await DestinationReview.findOne({ destination: d._id, author: user._id }).lean() : null;
    const ratings = await attractionRatings(d._id, user);
    const [reviews, stays, similar] = await Promise.all([
        DestinationReview.find({ destination: d._id }).sort({ createdAt: -1 }).limit(20).populate("author", "username displayName").lean(),
        Listing.find({ country: d.country }).sort({ avgRating: -1, reviewCount: -1 }).limit(4).lean(),
        Destination.find({ _id: { $ne: d._id }, tags: { $in: d.tags } }).sort({ rank: 1 }).limit(3).lean(),
    ]);
    const saved = savedSet(user);
    const isAdmin = user && user.role === "admin";
    const e = d.expenses || {};

    return {
        destination: {
            ...card(d, saved),
            description: d.description,
            localCurrency: countryCurrency[d.country] || null,
            images: d.images.map((i) => i.url),
            credits: d.images.filter((i) => i.credit).map((i) => ({ text: i.credit, url: i.creditUrl })),
            attractions: (d.attractions || []).map((a) => ({ ...point(a), rating: null, ratings: 0, myRating: null, ...ratings[a.name] })),
            travelTips: d.travelTips || [],
            expenses: e.stay === undefined ? null : { stay: e.stay, food: e.food, transport: e.transport, activities: e.activities },
            nearby: (d.nearby || []).map((n) => ({ ...point(n), distanceKm: here && n.geometry ? distanceKm(here, n.geometry.coordinates) : null })),
        },
        stays: stays.map((s) => ({
            id: String(s._id),
            title: s.title,
            location: s.location,
            image: s.image && s.image.url,
            price: s.price,
            currency: s.currency,
            rating: s.reviewCount ? s.avgRating : null,
        })),
        reviews: reviews.map((r) => ({
            id: String(r._id),
            rating: r.rating,
            comment: r.comment,
            images: (r.images || []).map((i) => ({ url: i.url, id: i.filename || i.url })),
            mine: Boolean(user && r.author && String(r.author._id) === String(user._id)),
            username: r.author ? r.author.username : null,
            edited: r.updatedAt - r.createdAt > 60000,
            author: r.author ? r.author.displayName || r.author.username : "Former member",
            createdAt: r.createdAt,
            canDelete: Boolean(user && (isAdmin || (r.author && String(r.author._id) === String(user._id)))),
        })),
        reviewed: Boolean(mine),
        similar: similar.map((x) => card(x, saved)),
    };
}

// Returns true when the destination is now saved.
async function toggleSaved(slug, user) {
    const d = await findBySlug(slug);
    const has = savedSet(user).has(String(d._id));
    await User.updateOne({ _id: user._id }, has ? { $pull: { savedDestinations: d._id } } : { $addToSet: { savedDestinations: d._id } });
    return !has;
}

const MAX_REVIEW_PHOTOS = 4;

function assertPhotos(count) {
    if (count > MAX_REVIEW_PHOTOS) throw new ExpressError(400, `A review can have up to ${MAX_REVIEW_PHOTOS} photos.`);
}

async function addReview(slug, user, { rating, comment }, files = []) {
    const d = await findBySlug(slug);
    const already = () => new ExpressError(409, "You've already reviewed this place. Edit your review instead.");
    if (await DestinationReview.exists({ destination: d._id, author: user._id })) throw already();
    assertPhotos(files.length);
    const images = await saveImages(files);
    try {
        await DestinationReview.create({ destination: d._id, author: user._id, rating, comment, images });
    } catch (err) {
        await Promise.all(images.map(removeImage));
        if (err.code === 11000) throw already();
        throw err;
    }
    await DestinationReview.refresh(d._id);
}

// Only the author changes a review.
async function editReview(slug, reviewId, user, { rating, comment, remove }, files = []) {
    const d = await findBySlug(slug);
    const review = await DestinationReview.findOne({ _id: reviewId, destination: d._id, author: user._id });
    if (!review) throw new ExpressError(404, "That review does not exist, or is not yours.");
    const drop = new Set([].concat(remove || []));
    const removed = review.images.filter((i) => drop.has(i.filename || i.url));
    const kept = review.images.filter((i) => !drop.has(i.filename || i.url));
    assertPhotos(kept.length + files.length);
    const added = await saveImages(files);
    review.set({ rating, comment, images: [...kept, ...added] });
    await review.save();
    await Promise.all(removed.map(removeImage));
    await DestinationReview.refresh(d._id);
}

// The author or an admin; the ownership check is part of the delete itself.
async function removeReview(slug, reviewId, user) {
    const d = await findBySlug(slug);
    const filter = { _id: reviewId, destination: d._id, ...(user.role !== "admin" && { author: user._id }) };
    const gone = await DestinationReview.findOneAndDelete(filter);
    if (!gone) throw new ExpressError(404, "That review does not exist, or is not yours.");
    await Promise.all([Report.deleteMany({ target: gone._id }), ...gone.images.map(removeImage)]);
    await DestinationReview.refresh(d._id);
}

// { "Sight name": { rating, ratings, myRating } }
async function attractionRatings(destinationId, user) {
    const [rows, mine] = await Promise.all([
        AttractionRating.aggregate([{ $match: { destination: destinationId } }, { $group: { _id: "$attraction", avg: { $avg: "$rating" }, count: { $sum: 1 } } }]),
        user ? AttractionRating.find({ destination: destinationId, author: user._id }).lean() : [],
    ]);
    const own = Object.fromEntries(mine.map((m) => [m.attraction, m.rating]));
    return Object.fromEntries(rows.map((r) => [r._id, { rating: Math.round(r.avg * 10) / 10, ratings: r.count, myRating: own[r._id] || null }]));
}

async function rateAttraction(slug, user, { name, rating }) {
    const d = await findBySlug(slug);
    if (!d.attractions.some((a) => a.name === name)) throw new ExpressError(404, "That sight is not in this guide.");
    const key = { destination: d._id, attraction: name, author: user._id };
    await AttractionRating.updateOne(key, { rating }, { upsert: true });
    return (await attractionRatings(d._id, user))[name];
}

async function savedFor(userId) {
    const user = await User.findById(userId).populate("savedDestinations").lean();
    const docs = (user.savedDestinations || []).filter(Boolean);
    const saved = new Set(docs.map((x) => String(x._id)));
    return docs.map((d) => card(d, saved));
}

// Chosen places first, then the most shared interests; a daily budget rules out dearer ones.
async function recommend({ interests, preferred, maxCost, exclude }) {
    const chosen = new Set(preferred.map(String));
    const docs = await Destination.find({ _id: { $nin: exclude } }).sort({ rank: 1, name: 1 }).lean();
    const score = (d) => (chosen.has(String(d._id)) ? 100 : 0) + d.tags.filter((t) => interests.includes(t)).length;
    return docs
        .filter((d) => chosen.has(String(d._id)) || ((!maxCost || d.avgDailyCost <= maxCost) && (!interests.length || score(d) > 0)))
        .sort((a, b) => score(b) - score(a))
        .slice(0, 4)
        .map((d) => card(d, new Set()));
}

module.exports = { SORTS, SEASONS, list, suggest, detail, toggleSaved, addReview, editReview, rateAttraction, removeReview, savedFor, recommend, distanceKm };
