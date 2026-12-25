const ExpressError = require("../utils/ExpressError");

const OBJECT_ID = /^[a-f\d]{24}$/i;

// router.param() handler: any :id / :reviewId / :bookingId must be a real
// 24-hex ObjectId, otherwise respond 404 before touching the database.
// (mongoose.isValidObjectId also accepts any 12-character string, which is too loose.)
module.exports.objectId = (req, res, next, value) => {
    if (OBJECT_ID.test(value)) return next();
    next(new ExpressError(404, "That page or item does not exist."));
};

module.exports.OBJECT_ID = OBJECT_ID;
