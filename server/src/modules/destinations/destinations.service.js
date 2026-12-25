// Destination discovery: search, filters, details, saved places and traveller reviews.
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
            attractions: (d.attractions || []).map(point),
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

async function addReview(slug, user, { rating, comment }) {
    const d = await findBySlug(slug);
    try {
        await DestinationReview.create({ destination: d._id, author: user._id, rating, comment });
    } catch (err) {
        if (err.code === 11000) throw new ExpressError(409, "You've already reviewed this place. Delete your review to write a new one.");
        throw err;
    }
    await DestinationReview.refresh(d._id);
}

// The author or an admin; the ownership check is part of the delete itself.
async function removeReview(slug, reviewId, user) {
    const d = await findBySlug(slug);
    const filter = { _id: reviewId, destination: d._id, ...(user.role !== "admin" && { author: user._id }) };
    if (!(await DestinationReview.findOneAndDelete(filter))) throw new ExpressError(404, "That review does not exist, or is not yours.");
    await DestinationReview.refresh(d._id);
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

module.exports = { SORTS, SEASONS, list, suggest, detail, toggleSaved, addReview, removeReview, savedFor, recommend, distanceKm };
