const User = require("./user.model");
const Listing = require("../listings/listing.model");
const ExpressError = require("../../utils/ExpressError");
const { saveImage, removeImage } = require("../../services/storage");

// The only user fields the API ever sends out.
const publicUser = (u) =>
    u
        ? {
              id: String(u._id),
              username: u.username,
              email: u.email,
              displayName: u.displayName || null,
              avatarUrl: (u.avatar && u.avatar.url) || null,
              role: u.role,
              emailVerified: Boolean(u.emailVerified),
              hasPassword: u.hasPassword !== false,
          }
        : null;

const countListings = (userId) => Listing.countDocuments({ owner: userId });

async function updateProfile(userId, { displayName, bio, removeAvatar }, file) {
    const user = await User.findById(userId);
    user.displayName = displayName || undefined;
    user.bio = bio || undefined;

    const current = user.avatar && user.avatar.filename ? { ...user.avatar.toObject() } : null;
    let replaced = null;
    if (file) {
        const saved = await saveImage(file, { transformation: [{ width: 256, height: 256, crop: "fill", gravity: "face" }] });
        replaced = current;
        user.avatar = saved;
    } else if (removeAvatar) {
        replaced = current;
        user.avatar = undefined;
    }
    await user.save();
    if (replaced) await removeImage(replaced);
}

async function listFavourites(userId) {
    const user = await User.findById(userId).populate("favourites").lean();
    return (user.favourites || []).filter(Boolean);
}

// Returns true when the listing is now saved. $pull / $addToSet keep double-clicks harmless.
async function toggleFavourite(user, listingId) {
    if (!(await Listing.exists({ _id: listingId }))) throw new ExpressError(404, "That listing does not exist.");
    const has = (user.favourites || []).some((f) => f.equals(listingId));
    await User.updateOne(
        { _id: user._id },
        has ? { $pull: { favourites: listingId } } : { $addToSet: { favourites: listingId } }
    );
    return !has;
}

module.exports = { publicUser, countListings, updateProfile, listFavourites, toggleFavourite };
