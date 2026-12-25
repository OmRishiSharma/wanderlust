// Destination queries. Ratings and reviews come from real guest reviews of stays in the
// same country: destinations have no invented scores of their own.
const Destination = require("./destination.model");
const Listing = require("../listings/listing.model");
const Review = require("../reviews/review.model");
const User = require("../users/user.model");
const ExpressError = require("../../utils/ExpressError");
const { escapeRegex } = require("../listings/search");

const SORTS = {
    popular: { rank: 1, name: 1 },
    name: { name: 1 },
    cost_asc: { avgDailyCost: 1, name: 1 },
    cost_desc: { avgDailyCost: -1, name: 1 },
};

// { "Japan": { rating: 4.3, reviews: 12, stays: 2 }, ... }
async function statsByCountry() {
    const rows = await Listing.aggregate([
        {
            $group: {
                _id: "$country",
                stays: { $sum: 1 },
                reviews: { $sum: "$reviewCount" },
                points: { $sum: { $multiply: ["$avgRating", "$reviewCount"] } },
            },
        },
    ]);
    return new Map(
        rows.map((r) => [r._id, { stays: r.stays, reviews: r.reviews, rating: r.reviews ? Math.round((r.points / r.reviews) * 10) / 10 : null }])
    );
}

const card = (d, stats, saved) => {
    const s = stats.get(d.country) || { stays: 0, reviews: 0, rating: null };
    return {
        slug: d.slug,
        name: d.name,
        country: d.country,
        region: d.region,
        image: d.images[0] ? d.images[0].url : null,
        tags: d.tags,
        avgDailyCost: d.avgDailyCost,
        currency: d.currency,
        rating: s.rating,
        reviewCount: s.reviews,
        stayCount: s.stays,
        saved: saved.has(String(d._id)),
    };
};

const savedSet = (user) => new Set(((user && user.savedDestinations) || []).map(String));

async function list({ q, tag, month, sort, limit }, user) {
    const filter = {};
    if (q) {
        const rx = new RegExp(escapeRegex(q), "i");
        filter.$or = [{ name: rx }, { country: rx }, { region: rx }, { tags: rx }];
    }
    if (tag) filter.tags = tag;
    if (month) filter.bestMonths = month;
    const [docs, tags, stats] = await Promise.all([
        Destination.find(filter).sort(SORTS[sort]).limit(limit).lean(),
        Destination.distinct("tags"),
        statsByCountry(),
    ]);
    return { destinations: docs.map((d) => card(d, stats, savedSet(user))), tags: tags.sort() };
}

const findBySlug = async (slug) => {
    const d = await Destination.findOne({ slug }).lean();
    if (!d) throw new ExpressError(404, "That destination does not exist.");
    return d;
};

async function detail(slug, user) {
    const d = await findBySlug(slug);
    const [stats, stays, similar] = await Promise.all([
        statsByCountry(),
        Listing.find({ country: d.country }).sort({ avgRating: -1, reviewCount: -1 }).limit(20).lean(),
        Destination.find({ _id: { $ne: d._id }, tags: { $in: d.tags } }).sort({ rank: 1 }).limit(3).lean(),
    ]);
    const reviews = await Review.find({ listing: { $in: stays.map((s) => s._id) } })
        .sort({ createdAt: -1 })
        .limit(4)
        .populate("author", "username displayName")
        .populate("listing", "title")
        .lean();
    const saved = savedSet(user);

    return {
        destination: {
            ...card(d, stats, saved),
            description: d.description,
            bestMonths: d.bestMonths,
            coordinates: d.geometry ? d.geometry.coordinates : null,
            attractions: (d.attractions || []).map((a) => ({ name: a.name, note: a.note, coordinates: a.geometry ? a.geometry.coordinates : null })),
        },
        stays: stays.slice(0, 4).map((s) => ({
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
            stay: r.listing ? r.listing.title : null,
            createdAt: r.createdAt,
        })),
        similar: similar.map((x) => card(x, stats, saved)),
    };
}

// Returns true when the destination is now saved.
async function toggleSaved(slug, user) {
    const d = await findBySlug(slug);
    const has = savedSet(user).has(String(d._id));
    await User.updateOne({ _id: user._id }, has ? { $pull: { savedDestinations: d._id } } : { $addToSet: { savedDestinations: d._id } });
    return !has;
}

async function savedFor(userId) {
    const [user, stats] = await Promise.all([User.findById(userId).populate("savedDestinations").lean(), statsByCountry()]);
    const docs = (user.savedDestinations || []).filter(Boolean);
    return docs.map((d) => card(d, stats, new Set(docs.map((x) => String(x._id)))));
}

// Chosen places first, then the most shared interests; a daily budget rules out dearer ones.
async function recommend({ interests, preferred, maxCost, exclude }) {
    const chosen = new Set(preferred.map(String));
    const [docs, stats] = await Promise.all([Destination.find({ _id: { $nin: exclude } }).sort({ rank: 1, name: 1 }).lean(), statsByCountry()]);
    const score = (d) => (chosen.has(String(d._id)) ? 100 : 0) + d.tags.filter((t) => interests.includes(t)).length;
    return docs
        .filter((d) => chosen.has(String(d._id)) || ((!maxCost || d.avgDailyCost <= maxCost) && (!interests.length || score(d) > 0)))
        .sort((a, b) => score(b) - score(a))
        .slice(0, 4)
        .map((d) => card(d, stats, new Set()));
}

module.exports = { SORTS, list, detail, toggleSaved, savedFor, recommend };
