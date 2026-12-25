const reviews = require("./reviews.service");

module.exports.create = async (req, res) => {
    const { error } = await reviews.addReview(req.params.id, req.user._id, req.body.review);
    if (error) req.flash("error", error);
    else req.flash("success", "Thanks for your review!");
    res.redirect(`/listings/${req.params.id}#reviews`);
};

module.exports.destroy = async (req, res) => {
    const { id, reviewId } = req.params;
    await reviews.removeReview(id, reviewId);
    req.flash("success", "Review deleted.");
    res.redirect(`/listings/${id}#reviews`);
};
