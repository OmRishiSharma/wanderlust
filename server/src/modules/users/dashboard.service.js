// Everything the signed-in dashboard shows, built from the user's own records.
const Booking = require("../bookings/booking.model");
const Review = require("../reviews/review.model");
const { bookingsFor } = require("../bookings/bookings.service");
const { savedFor } = require("../destinations/destinations.service");
const { listFavourites } = require("./users.service");
const User = require("./user.model");
const destinations = require("../destinations/destinations.service");
const trips = require("../trips/trips.service");
const currency = require("../../services/currency");

const MONTHS = 6;

// Confirmed booking totals per check-in month, in INR: the last five months and this one, plus upcoming.
async function spending(userId, now = new Date()) {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTHS - 1), 1));
    await currency.ensureRates();
    const bookings = await Booking.find({ guest: userId, status: "confirmed", checkIn: { $gte: from } }).lean();

    const months = Array.from({ length: MONTHS }, (_, i) => ({
        month: new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + i, 1)).toISOString().slice(0, 7),
        total: 0,
    }));
    let upcoming = 0;
    for (const b of bookings) {
        const amount = currency.convert(b.totalPrice, b.currency || "INR", "INR");
        const bucket = months.find((m) => m.month === b.checkIn.toISOString().slice(0, 7));
        if (bucket) bucket.total += amount;
        else upcoming += amount;
    }
    months.forEach((m) => (m.total = Math.round(m.total)));
    return { currency: "INR", months, later: Math.round(upcoming) };
}

async function activity(userId) {
    const [bookings, reviews] = await Promise.all([
        Booking.find({ guest: userId }).sort({ createdAt: -1 }).limit(5).populate("listing", "title").lean(),
        Review.find({ author: userId }).sort({ createdAt: -1 }).limit(5).populate("listing", "title").lean(),
    ]);
    const entry = (type, doc, text) => ({ id: `${type}-${doc._id}`, type, text, at: doc.createdAt });
    const title = (doc) => (doc.listing ? doc.listing.title : "a removed listing");
    return [
        ...bookings.map((b) => entry("booking", b, `${b.status === "cancelled" ? "Cancelled" : "Booked"} ${title(b)}`)),
        ...reviews.map((r) => entry("review", r, `Reviewed ${title(r)}`)),
    ]
        .sort((a, b) => b.at - a.at)
        .slice(0, 5);
}

// Destinations matching the traveller's preferences that they haven't saved yet.
async function recommend(userId) {
    const user = await User.findById(userId).select("preferences savedDestinations").lean();
    const { interests = [], preferredDestinations = [], dailyBudget } = user.preferences || {};
    if (!interests.length && !preferredDestinations.length && !dailyBudget) return [];
    return destinations.recommend({ interests, preferred: preferredDestinations, maxCost: dailyBudget, exclude: user.savedDestinations || [] });
}

async function dashboard(userId) {
    const [{ upcoming }, saved, stays, recent, spend, recommended, planned] = await Promise.all([
        bookingsFor(userId),
        savedFor(userId),
        listFavourites(userId),
        activity(userId),
        spending(userId),
        recommend(userId),
        trips.list(userId),
    ]);
    const today = new Date().toISOString().slice(0, 10);
    return {
        upcoming: upcoming
            .filter((b) => b.listing)
            .reverse() // soonest first
            .map((b) => ({
                id: String(b._id),
                stayId: String(b.listing._id),
                title: b.listing.title,
                location: `${b.listing.location}, ${b.listing.country}`,
                image: b.listing.image && b.listing.image.url,
                checkIn: b.checkIn,
                checkOut: b.checkOut,
                nights: b.nights,
                guests: b.guests,
                total: b.totalPrice,
                currency: b.currency,
            })),
        savedDestinations: saved,
        savedStays: stays.slice(0, 4).map((l) => ({ id: String(l._id), title: l.title, location: l.location, image: l.image && l.image.url })),
        activity: recent,
        spending: spend,
        recommended,
        trips: planned.filter((t) => t.endDate >= today).reverse().slice(0, 4), // soonest first
    };
}

module.exports = { dashboard, spending };
