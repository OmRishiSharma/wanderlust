const express = require("express");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const controller = require("./users.controller");
const { isLoggedIn, noindex } = require("../../middleware/auth");
const { parseAvatar } = require("../../services/storage");
const { validateProfile } = require("./users.validation");
const { formLimiter } = require("../../middleware/rateLimit");

const profileLimiter = formLimiter(20, 60 * 60 * 1000, "Too many profile changes. Please try again later.", "/profile");

router.get("/currency/:code", controller.setCurrency);

// private pages: never indexed
router.get("/profile", noindex, isLoggedIn, wrapAsync(controller.profile));
router.post("/profile", isLoggedIn, profileLimiter, parseAvatar, validateProfile, wrapAsync(controller.updateProfile));
router.get("/favourites", noindex, isLoggedIn, wrapAsync(controller.favourites));

module.exports = router;
