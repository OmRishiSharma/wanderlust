const express = require("express");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const controller = require("./users.controller");
const { isLoggedIn, noindex } = require("../../middleware/auth");
const { parseAvatar } = require("../../services/storage");
const { validateProfile } = require("./users.validation");

router.get("/currency/:code", controller.setCurrency);

// private pages: never indexed
router.get("/profile", noindex, isLoggedIn, wrapAsync(controller.profile));
router.post("/profile", isLoggedIn, parseAvatar, validateProfile, wrapAsync(controller.updateProfile));
router.get("/favourites", noindex, isLoggedIn, wrapAsync(controller.favourites));

module.exports = router;
