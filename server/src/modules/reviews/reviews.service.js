const Listing = require("../listings/listing.model");
const Booking = require("../bookings/booking.model");
const Review = require("./review.model");
const ExpressError = require("../../utils/ExpressError");
const { startOfTodayUTC } = require("../bookings/booking.rules");

// Only guests whose check-out date has been reached may review.
const hasCompletedStay = async (listingId, userId) =>
    Boolean(
        await Booking.exists({ listing: listingId, guest: userId, status: "confirmed", checkOut: { $lte: startOfTodayUTC() } })
    );

// Returns { error } with a message for the visitor, or {} on success.
async function addReview(listingId, userId, data) {
    const listing = await Listing.findById(listingId).select("owner");
    if (!listing) throw new ExpressError(404, "That listing does not exist.");
    if (listing.owner.equals(userId)) return { error: "You can't review your own listing." };
    if (!(await hasCompletedStay(listing._id, userId))) return { error: "You can review a stay after your check-out date." };

    try {
        await Review.create({ ...data, author: userId, listing: listing._id });
    } catch (err) {
        if (err.code === 11000) return { error: "You've already reviewed this stay. Delete your review to write a new one." };
        throw err;
    }
    await Review.refreshListingStats(listing._id);
    return {};
}

async function removeReview(listingId, reviewId) {
    await Review.findOneAndDelete({ _id: reviewId, listing: listingId });
    await Review.refreshListingStats(listingId); // recalculates the average + count
}

module.exports = { addReview, removeReview, hasCompletedStay };
