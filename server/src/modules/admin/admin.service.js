// Platform management. Routes guard these with requireAdmin.
const User = require("../users/user.model");
const Listing = require("../listings/listing.model");
const Booking = require("../bookings/booking.model");
const Review = require("../reviews/review.model");
const Destination = require("../destinations/destination.model");
const DestinationReview = require("../destinations/destinationReview.model");
const listings = require("../listings/listings.service");
const { removeReview } = require("../reviews/reviews.service");
const { deleteAccount } = require("../users/account.service");
const { startOfTodayUTC } = require("../bookings/booking.rules");
const { escapeRegex } = require("../listings/search");
const ExpressError = require("../../utils/ExpressError");

const PAGE = 20;

async function paged(Model, filter, page, query) {
    const total = await Model.countDocuments(filter);
    const pages = Math.max(1, Math.ceil(total / PAGE));
    const at = Math.min(Math.max(1, Number(page) || 1), pages);
    const docs = await query(Model.find(filter).sort({ createdAt: -1, _id: -1 }).skip((at - 1) * PAGE).limit(PAGE)).lean();
    return { docs, page: at, pages, total };
}

const search = (q, fields) => (q ? { $or: fields.map((f) => ({ [f]: new RegExp(escapeRegex(String(q).slice(0, 60)), "i") })) } : {});

async function stats() {
    const [users, destinations, stays, bookings, reviews] = await Promise.all(
        [User, Destination, Listing, Booking, Review].map((m) => m.estimatedDocumentCount())
    );
    return { users, destinations, stays, bookings, reviews };
}

const adminUser = (u) => ({
    id: String(u._id),
    username: u.username,
    email: u.email,
    role: u.role,
    suspended: Boolean(u.suspended),
    emailVerified: Boolean(u.emailVerified),
    createdAt: u.createdAt,
});

async function listUsers({ q, page }) {
    const { docs, ...rest } = await paged(User, search(q, ["username", "email"]), page, (x) => x);
    return { users: docs.map(adminUser), ...rest };
}

async function findOther(actor, id) {
    if (String(actor._id) === String(id)) throw new ExpressError(409, "You can't change or delete your own account here.");
    const user = await User.findById(id);
    if (!user) throw new ExpressError(404, "That user does not exist.");
    return user;
}

// Because an admin can't touch their own account, at least one active admin always remains.
async function updateUser(actor, id, { role, suspended }) {
    const user = await findOther(actor, id);
    if (role) user.role = role;
    if (suspended !== undefined) {
        user.suspended = suspended;
        if (suspended) user.sessionVersion += 1; // signs them out now
    }
    await user.save();
    return adminUser(user);
}

async function deleteUser(actor, id) {
    await deleteAccount(await findOther(actor, id));
}

const toPoint = (p) => ({ name: p.name, note: p.note, geometry: { type: "Point", coordinates: [p.lng, p.lat] } });
const fromPoint = (p) => ({ name: p.name, note: p.note || "", lng: p.geometry?.coordinates[0], lat: p.geometry?.coordinates[1] });

const destinationFields = ({ images, lat, lng, attractions, nearby, expenses, ...rest }) => ({
    ...rest,
    images: images.map((url) => ({ url })),
    geometry: { type: "Point", coordinates: [lng, lat] },
    attractions: attractions.map(toPoint),
    nearby: nearby.map(toPoint),
    expenses: expenses || undefined,
});

const editable = (d) => ({
    slug: d.slug,
    name: d.name,
    country: d.country,
    region: d.region || "",
    description: d.description || "",
    city: d.city || "",
    images: d.images.map((i) => i.url),
    travelTips: d.travelTips || [],
    expenses: d.expenses?.stay === undefined ? null : { stay: d.expenses.stay, food: d.expenses.food, transport: d.expenses.transport, activities: d.expenses.activities },
    tags: d.tags,
    bestMonths: d.bestMonths,
    avgDailyCost: d.avgDailyCost,
    lng: d.geometry ? d.geometry.coordinates[0] : null,
    lat: d.geometry ? d.geometry.coordinates[1] : null,
    attractions: (d.attractions || []).map(fromPoint),
    nearby: (d.nearby || []).map(fromPoint),
});

async function listDestinations() {
    const docs = await Destination.find().sort({ rank: 1, name: 1 }).lean();
    return { destinations: docs.map(editable) };
}

async function createDestination(data) {
    const slug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (slug === "suggest") throw new ExpressError(400, "Please choose a different name.");
    if (!slug) throw new ExpressError(400, "The name needs some Latin letters or numbers.");
    if (await Destination.exists({ slug })) throw new ExpressError(409, "A destination with that name already exists.");
    return editable(await Destination.create({ ...destinationFields(data), slug, currency: "INR" }));
}

// The slug (and so the public address) stays the same when a destination is renamed.
async function updateDestination(slug, data) {
    const doc = await Destination.findOne({ slug });
    if (!doc) throw new ExpressError(404, "That destination does not exist.");
    doc.set(destinationFields(data));
    await doc.save();
    return editable(doc);
}

async function deleteDestination(slug) {
    const doc = await Destination.findOneAndDelete({ slug });
    if (!doc) throw new ExpressError(404, "That destination does not exist.");
    await DestinationReview.deleteMany({ destination: doc._id });
    await User.updateMany({}, { $pull: { savedDestinations: doc._id, "preferences.preferredDestinations": doc._id } });
}

async function listStays({ q, page }) {
    const { docs, ...rest } = await paged(Listing, search(q, ["title", "location", "country"]), page, (x) => x.populate("owner", "username"));
    return {
        stays: docs.map((l) => ({ id: String(l._id), title: l.title, location: `${l.location}, ${l.country}`, host: l.owner?.username || "unknown", reviewCount: l.reviewCount })),
        ...rest,
    };
}

// Removing a stay erases its bookings, so it is refused while guests are still due.
async function deleteStay(id) {
    const due = await Booking.countDocuments({ listing: id, status: "confirmed", checkOut: { $gt: startOfTodayUTC() } });
    if (due) throw new ExpressError(409, `This stay has ${due} upcoming booking(s). Cancel them first.`);
    await listings.remove(id);
}

async function listReviews({ page }) {
    const { docs, ...rest } = await paged(Review, {}, page, (x) => x.populate("author", "username").populate("listing", "title"));
    return {
        reviews: docs.map((r) => ({ id: String(r._id), rating: r.rating, comment: r.comment, author: r.author?.username || "unknown", stay: r.listing?.title || "removed stay" })),
        ...rest,
    };
}

async function listPlaceReviews({ page }) {
    const { docs, ...rest } = await paged(DestinationReview, {}, page, (x) => x.populate("author", "username").populate("destination", "name"));
    return {
        "place-reviews": docs.map((r) => ({ id: String(r._id), rating: r.rating, comment: r.comment, author: r.author?.username || "unknown", place: r.destination?.name || "removed place" })),
        ...rest,
    };
}

async function deletePlaceReview(id) {
    const review = await DestinationReview.findByIdAndDelete(id);
    if (!review) throw new ExpressError(404, "That review does not exist.");
    await DestinationReview.refresh(review.destination);
}

async function deleteReview(id) {
    const review = await Review.findById(id).select("listing");
    if (!review) throw new ExpressError(404, "That review does not exist.");
    await removeReview(review.listing, review._id);
}

module.exports = {
    stats,
    listUsers,
    updateUser,
    deleteUser,
    listDestinations,
    createDestination,
    updateDestination,
    deleteDestination,
    listStays,
    deleteStay,
    listReviews,
    deleteReview,
    listPlaceReviews,
    deletePlaceReview,
};
