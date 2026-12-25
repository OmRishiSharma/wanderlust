// Booking persistence with an atomic double-booking guarantee.
//
// Strategy: create the Booking, then claim one BookingNight slot per night.
// BookingNight has a unique (listing, night) index, so if any night is already
// taken the insert fails; we then roll back what we created and report a
// conflict. Because the uniqueness check happens inside MongoDB, concurrent
// requests cannot both succeed for overlapping dates.
const Booking = require("./booking.model");
const BookingNight = require("./bookingNight.model");
const Listing = require("../listings/listing.model");
const ExpressError = require("../../utils/ExpressError");
const { validateStay, startOfTodayUTC } = require("./booking.rules");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const isDuplicateKey = (err) =>
    err && (err.code === 11000 || (err.writeErrors || []).some((w) => w.code === 11000) || /E11000/.test(err.message || ""));

const nightsOf = (checkIn, nights) =>
    Array.from({ length: nights }, (_, i) => new Date(checkIn.getTime() + i * MS_PER_DAY));

// stay = { checkIn: Date, checkOut: Date, nights: number }
// Returns { booking } on success or { conflict: true } if any night is taken.
async function createBooking({ listing, guestId, stay, guests }) {
    const booking = await Booking.create({
        listing: listing._id,
        guest: guestId,
        checkIn: stay.checkIn,
        checkOut: stay.checkOut,
        guests,
        nights: stay.nights,
        currency: listing.currency || "INR",
        pricePerNight: listing.price,
        totalPrice: stay.nights * listing.price,
    });

    try {
        await BookingNight.insertMany(
            nightsOf(stay.checkIn, stay.nights).map((night) => ({ listing: listing._id, night, booking: booking._id })),
            { ordered: true }
        );
    } catch (err) {
        // Release any nights we managed to claim and drop the half-made booking.
        await Promise.all([
            BookingNight.deleteMany({ booking: booking._id }),
            Booking.deleteOne({ _id: booking._id }),
        ]);
        if (isDuplicateKey(err)) return { conflict: true };
        throw err;
    }
    return { booking };
}

// Marks a booking cancelled, then frees its nights. Status first: if we crash
// in between, the dates stay blocked rather than becoming double-bookable.
async function cancelBooking(booking) {
    booking.status = "cancelled";
    await booking.save();
    await BookingNight.deleteMany({ booking: booking._id });
}

// Creates missing slots for confirmed bookings (e.g. data created before slots existed).
async function backfillSlots() {
    let created = 0;
    for await (const b of Booking.find({ status: "confirmed" }).cursor()) {
        const docs = nightsOf(b.checkIn, b.nights).map((night) => ({ listing: b.listing, night, booking: b._id }));
        for (const d of docs) {
            const res = await BookingNight.updateOne({ listing: d.listing, night: d.night }, { $setOnInsert: d }, { upsert: true });
            if (res.upsertedCount) created++;
        }
    }
    return created;
}

// Checks the stay rules, then books. Returns { listing, stay } or { listing, error }.
async function bookStay(listingId, guestId, { checkIn, checkOut, guests }) {
    const listing = await Listing.findById(listingId);
    if (!listing) throw new ExpressError(404, "That listing does not exist.");
    if (listing.owner.equals(guestId)) return { listing, error: "You can't book your own listing." };

    const stay = validateStay({ checkIn, checkOut });
    if (stay.error) return { listing, error: stay.error };
    if (guests > listing.maxGuests) return { listing, error: `This stay sleeps up to ${listing.maxGuests} guests.` };

    const result = await createBooking({ listing, guestId, stay, guests });
    if (result.conflict) return { listing, error: "Sorry, those dates are no longer available." };
    return { listing, stay };
}

// A guest's bookings, split into upcoming and everything else.
async function bookingsFor(guestId) {
    const today = startOfTodayUTC();
    const bookings = await Booking.find({ guest: guestId })
        .populate("listing", "title image location country")
        .sort({ checkIn: -1 })
        .lean();
    const upcoming = bookings.filter((b) => b.status === "confirmed" && b.checkOut > today);
    const past = bookings.filter((b) => !upcoming.includes(b));
    return { upcoming, past, today };
}

// The guest, the listing's host or an admin may cancel. Returns { isGuest, listingId, error? }.
async function cancelAs(bookingId, user) {
    const booking = await Booking.findById(bookingId).populate("listing", "owner");
    if (!booking) throw new ExpressError(404, "That booking does not exist.");

    const isGuest = booking.guest.equals(user._id);
    const isHost = booking.listing && booking.listing.owner.equals(user._id);
    if (!isGuest && !isHost && user.role !== "admin") {
        throw new ExpressError(403, "You can't cancel someone else's booking.");
    }
    const listingId = booking.listing && booking.listing._id;
    if (booking.checkOut <= startOfTodayUTC()) return { isGuest, listingId, error: "Past stays can't be cancelled." };
    await cancelBooking(booking);
    return { isGuest, listingId };
}

module.exports = { createBooking, cancelBooking, backfillSlots, nightsOf, isDuplicateKey, bookStay, bookingsFor, cancelAs };
