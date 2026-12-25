const bookings = require("./bookings.service");

// POST /listings/:id/bookings
module.exports.create = async (req, res) => {
    const { listing, stay, error } = await bookings.bookStay(req.params.id, req.user._id, req.body.booking);
    if (error) {
        req.flash("error", error);
        return res.redirect(`/listings/${listing._id}#booking`);
    }
    req.flash("success", `Booked! ${stay.nights} night${stay.nights > 1 ? "s" : ""} at ${listing.title}.`);
    res.redirect("/trips");
};

// GET /trips
module.exports.mine = async (req, res) => {
    res.render("bookings/trips", { title: "Your trips", ...(await bookings.bookingsFor(req.user._id)) });
};

// DELETE /bookings/:bookingId
module.exports.cancel = async (req, res) => {
    const { isGuest, listingId, error } = await bookings.cancelAs(req.params.bookingId, req.user);
    if (error) req.flash("error", error);
    else req.flash("success", "Booking cancelled.");
    res.redirect(isGuest ? "/trips" : `/listings/${listingId}`);
};
