const Review = require("./review.model");
const ExpressError = require("../../utils/ExpressError");
const wrapAsync = require("../../utils/wrapAsync");
const { isAdmin } = require("../../middleware/auth");

module.exports.isReviewAuthor = wrapAsync(async (req, res, next) => {
    const review = await Review.findById(req.params.reviewId).select("author");
    if (!review) throw new ExpressError(404, "That review does not exist.");
    if (!review.author.equals(req.user._id) && !isAdmin(req.user)) {
        req.flash("error", "You can only delete your own reviews.");
        return res.redirect(`/listings/${req.params.id}`);
    }
    next();
});
