const express = require("express");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const listings = require("./listings.controller");
const reviews = require("../reviews/reviews.controller");
const bookings = require("../bookings/bookings.controller");
const users = require("../users/users.controller");
const { isLoggedIn } = require("../../middleware/auth");
const { isOwner } = require("./listings.guards");
const { isReviewAuthor } = require("../reviews/reviews.guards");
const { objectId } = require("../../middleware/params");
const { formLimiter } = require("../../middleware/rateLimit");
const { validateListing } = require("./listings.validation");
const { validateReview } = require("../reviews/reviews.validation");
const { validateBooking } = require("../bookings/bookings.validation");
const { refererPath } = require("../../utils/url");
const { parseImages } = require("../../services/storage");

// Per-IP caps on write-heavy endpoints (in addition to the global limiter).
const backHere = (req) => refererPath(req, "/listings");
const reviewLimiter = formLimiter(15, 60 * 60 * 1000, "You're posting reviews too quickly. Please try again later.", backHere);
const listingLimiter = formLimiter(30, 60 * 60 * 1000, "Too many listing changes. Please try again later.", backHere);
const bookingLimiter = formLimiter(20, 60 * 60 * 1000, "Too many booking attempts. Please try again later.", backHere);

router.param("id", objectId);
router.param("reviewId", objectId);

router.get("/", wrapAsync(listings.index));
router.post("/", isLoggedIn, listingLimiter, parseImages, validateListing, wrapAsync(listings.create));
router.get("/new", isLoggedIn, listings.newForm);

router.get("/:id", wrapAsync(listings.show));
router.put("/:id", isLoggedIn, isOwner, listingLimiter, parseImages, validateListing, wrapAsync(listings.update));
router.delete("/:id", isLoggedIn, isOwner, wrapAsync(listings.destroy));
router.get("/:id/edit", isLoggedIn, isOwner, wrapAsync(listings.editForm));

// favourites (toggle)
router.post("/:id/favourite", isLoggedIn, wrapAsync(users.toggleFavourite));

// reviews
router.post("/:id/reviews", isLoggedIn, reviewLimiter, validateReview, wrapAsync(reviews.create));
router.delete("/:id/reviews/:reviewId", isLoggedIn, isReviewAuthor, wrapAsync(reviews.destroy));

// bookings
router.post("/:id/bookings", isLoggedIn, bookingLimiter, validateBooking, wrapAsync(bookings.create));

module.exports = router;
