const express = require("express");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const controller = require("./bookings.controller");
const { isLoggedIn, noindex } = require("../../middleware/auth");
const { objectId } = require("../../middleware/params");

router.param("bookingId", objectId);

router.get("/trips", noindex, isLoggedIn, wrapAsync(controller.mine));
router.delete("/bookings/:bookingId", isLoggedIn, wrapAsync(controller.cancel));

module.exports = router;
