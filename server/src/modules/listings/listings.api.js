const express = require("express");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const listings = require("./listings.controller");

// Marker data for the map; only listings inside the requested bounding box are returned.
router.get("/listings/map", wrapAsync(listings.mapMarkers));

module.exports = router;
