// What a signed-in user can change about themself. Every function takes the *session user*;
// no endpoint accepts a user id, so one account can never act on another.
const User = require("./user.model");
const OPTIONS = require("./preferences");
const { publicUser } = require("./users.service");
const Listing = require("../listings/listing.model");
const Booking = require("../bookings/booking.model");
const BookingNight = require("../bookings/bookingNight.model");
const Review = require("../reviews/review.model");
const Trip = require("../trips/trip.model");
const trips = require("../trips/trips.service");
const { removeForUser: removeConversations } = require("../ai/ai.service");
const realtime = require("../../realtime");
const Destination = require("../destinations/destination.model");
const DestinationReview = require("../destinations/destinationReview.model");
const { removeReview } = require("../reviews/reviews.service");
const { startOfTodayUTC } = require("../bookings/booking.rules");
const { saveImage, removeImage, uploadsEnabled } = require("../../services/storage");
const community = require("../community/community.service");
const members = require("../trips/members.service");
const AttractionRating = require("../destinations/attractionRating.model");
const { sendMail } = require("../../services/mailer");
const ExpressError = require("../../utils/ExpressError");

async function getProfile(userId) {
    const user = await User.findById(userId).populate("preferences.preferredDestinations", "slug name");
    const p = user.preferences || {};
    return {
        user: publicUser(user),
        profile: {
            displayName: user.displayName || "",
            bio: user.bio || "",
            homeCity: user.homeCity || "",
            homeCountry: user.homeCountry || "",
            phone: user.phone || "",
            preferences: {
                travelStyle: p.travelStyle || "",
                interests: [...(p.interests || [])],
                pace: p.pace || "",
                budgetLevel: p.budgetLevel || "",
                dailyBudget: p.dailyBudget ?? null,
                currency: p.currency || "",
                preferredDestinations: (p.preferredDestinations || []).filter(Boolean).map((d) => d.slug),
            },
        },
        options: OPTIONS,
        uploadsEnabled,
    };
}

// Only the fields that were sent are changed; an empty string clears one.
async function updateProfile(userId, data) {
    const set = {};
    const unset = {};
    const put = (path, value) => (value === "" || value === null ? (unset[path] = 1) : (set[path] = value));
    for (const key of ["displayName", "bio", "homeCity", "homeCountry", "phone"]) if (key in data) put(key, data[key]);
    for (const [key, value] of Object.entries(data.preferences || {})) {
        if (key !== "preferredDestinations") put(`preferences.${key}`, value);
        else set["preferences.preferredDestinations"] = await Destination.distinct("_id", { slug: { $in: value } });
    }
    await User.updateOne({ _id: userId }, { $set: set, $unset: unset }, { runValidators: true });
    return getProfile(userId);
}

async function setAvatar(userId, file) {
    if (!file) throw new ExpressError(400, "Choose a picture to upload.");
    const user = await User.findById(userId);
    const old = user.avatar && user.avatar.filename ? { ...user.avatar.toObject() } : null;
    user.avatar = await saveImage(file, { transformation: [{ width: 256, height: 256, crop: "fill", gravity: "face" }] });
    await user.save();
    if (old) await removeImage(old);
    return publicUser(user);
}

async function removeAvatar(userId) {
    const user = await User.findById(userId);
    const old = user.avatar && user.avatar.filename ? { ...user.avatar.toObject() } : null;
    user.avatar = undefined;
    await user.save();
    if (old) await removeImage(old);
    return publicUser(user);
}

// Checking through authenticate() means wrong guesses count towards the account lockout.
async function assertPassword(userId, password) {
    const user = await User.findById(userId);
    if (user.hasPassword === false) {
        throw new ExpressError(400, "Your account has no password yet. Use “Email me a link to set a password” first.");
    }
    const result = await user.authenticate(password);
    if (!result.user) throw new ExpressError(400, (result.error && result.error.message) || "That password is not correct.");
    return result.user;
}

// Bumping sessionVersion signs out every session; the caller logs the current one back in.
async function changePassword(userId, { currentPassword, newPassword }) {
    const user = await assertPassword(userId, currentPassword);
    await user.setPassword(newPassword);
    user.sessionVersion += 1;
    user.resetTokenHash = undefined;
    user.resetExpires = undefined;
    await user.save();
    realtime.endUser(user._id);
    return user;
}

async function revokeOtherSessions(userId) {
    realtime.endUser(userId);
    return User.findByIdAndUpdate(userId, { $inc: { sessionVersion: 1 } }, { returnDocument: "after" });
}

async function changeEmail(userId, { email, password }) {
    const user = await assertPassword(userId, password);
    if (email === user.email) throw new ExpressError(400, "That is already your email address.");
    if (await User.exists({ email })) throw new ExpressError(409, "An account with that email already exists.");
    const oldEmail = user.email;
    user.email = email;
    user.emailVerified = false;
    user.resetTokenHash = undefined; // links sent to the old address stop working
    user.resetExpires = undefined;
    user.verifyTokenHash = undefined;
    user.verifyExpires = undefined;
    await user.save();
    sendMail({
        to: oldEmail,
        subject: "Your Wanderlust email address was changed",
        text: `Hi ${user.username},\n\nThe email on your account is now ${email}. If you didn't do this, please contact us.`,
    }).catch((e) => console.error("email-change notice failed:", e.message));
    return user;
}

// Deletes the account and what belongs only to it. Refuses while other people depend on it.
// Used by the account itself and by admins.
async function deleteAccount(user) {
    const [listings, upcoming, otherAdmins] = await Promise.all([
        Listing.countDocuments({ owner: user._id }),
        Booking.countDocuments({ guest: user._id, status: "confirmed", checkOut: { $gt: startOfTodayUTC() } }),
        user.role === "admin" ? User.countDocuments({ role: "admin", suspended: { $ne: true }, _id: { $ne: user._id } }) : 1,
    ]);
    if (listings) throw new ExpressError(409, `This account still hosts ${listings} stay(s). Remove them first.`);
    if (upcoming) throw new ExpressError(409, `This account has ${upcoming} upcoming booking(s). Cancel them first.`);
    if (!otherAdmins) throw new ExpressError(409, "This is the only administrator. Make someone else an admin first.");

    for (const review of await Review.find({ author: user._id }).select("listing").lean()) {
        await removeReview(review.listing, review._id); // keeps each stay's rating right
    }
    const reviewed = await DestinationReview.distinct("destination", { author: user._id });
    const reviewPhotos = (await DestinationReview.find({ author: user._id }).select("images").lean()).flatMap((r) => r.images || []);
    await DestinationReview.deleteMany({ author: user._id });
    await Promise.all(reviewPhotos.map(removeImage));
    await Promise.all(reviewed.map((id) => DestinationReview.refresh(id)));
    const bookings = await Booking.distinct("_id", { guest: user._id });
    await Promise.all([
        BookingNight.deleteMany({ booking: { $in: bookings } }),
        Booking.deleteMany({ _id: { $in: bookings } }),
        Promise.resolve(realtime.endUser(user._id)),
        Trip.distinct("_id", { owner: user._id }).then(trips.removeAll),
        removeConversations(user._id),
        community.removeForUser(user._id),
        members.removeForUser(user._id),
        AttractionRating.deleteMany({ author: user._id }),
        Trip.updateMany({ "people.user": user._id }, { $unset: { "people.$[p].user": 1 } }, { arrayFilters: [{ "p.user": user._id }] }),
        Trip.updateMany({ "collaborators.user": user._id }, { $pull: { collaborators: { user: user._id } } }),
    ]);
    await User.deleteOne({ _id: user._id });
    await removeImage(user.avatar);
}

// The account owner confirms with their password (or their username if they only use Google).
async function deleteOwnAccount(userId, { password, confirm }) {
    let user = await User.findById(userId);
    if (user.hasPassword === false) {
        if (confirm !== user.username) throw new ExpressError(400, "Type your username exactly to confirm.");
    } else {
        if (!password) throw new ExpressError(400, "Enter your password to confirm.");
        user = await assertPassword(userId, password);
    }
    await deleteAccount(user);
}

module.exports = {
    getProfile,
    updateProfile,
    setAvatar,
    removeAvatar,
    changePassword,
    changeEmail,
    revokeOtherSessions,
    deleteAccount,
    deleteOwnAccount,
};
