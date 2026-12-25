const Listing = require("./listing.model");
const ExpressError = require("../../utils/ExpressError");
const wrapAsync = require("../../utils/wrapAsync");
const { isAdmin } = require("../../middleware/auth");

module.exports.isOwner = wrapAsync(async (req, res, next) => {
    const listing = await Listing.findById(req.params.id).select("owner");
    if (!listing) throw new ExpressError(404, "That listing does not exist.");
    if (!listing.owner.equals(req.user._id) && !isAdmin(req.user)) {
        req.flash("error", "You don't have permission to do that.");
        return res.redirect(`/listings/${req.params.id}`);
    }
    next();
});
