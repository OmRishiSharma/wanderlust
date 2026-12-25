// Versioned JSON API used by the React client. Each module adds its router here.
const express = require("express");
const mongoose = require("mongoose");
const { ensureToken } = require("../middleware/csrf");
const { requireAuth } = require("../middleware/auth");
const wrapAsync = require("../utils/wrapAsync");
const realtime = require("../realtime");
const trips = require("../modules/trips/trips.service");
const { dashboard } = require("../modules/users/dashboard.service");

const router = express.Router();

router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

router.get("/health", (req, res) => res.json({ status: "ok", db: mongoose.connection.readyState === 1 }));
// Send the token back in the x-csrf-token header on every POST/PUT/PATCH/DELETE.
router.get("/csrf", (req, res) => res.json({ csrfToken: ensureToken(req) }));
router.use("/auth", require("../modules/auth/auth.api"));
router.use("/account", require("../modules/users/account.api"));
router.use("/admin", require("../modules/admin/admin.api"));
router.use("/ai", require("../modules/ai/ai.api"));
router.use("/tools", require("../modules/tools/tools.api"));
// after a successful change to a trip, tell whoever else is looking at it
router.use("/trips/:tripId", (req, res, next) => {
    const { tripId } = req.params;
    if (req.method !== "GET" && !req.path.endsWith("/recommend")) res.on("finish", () => res.statusCode < 300 && realtime.notify(tripId));
    next();
});
router.use("/", require("../modules/trips/collab.api"));
router.use("/trips/:tripId", require("../modules/expenses/expenses.api"));
router.use("/trips", require("../modules/trips/trips.api"));
router.get("/shared/:token", wrapAsync(async (req, res) => res.json({ trip: await trips.shared(String(req.params.token)) })));
router.use("/vitals", require("../modules/vitals/vitals.api").router);
router.use("/community", require("../modules/community/community.api"));
router.use("/destinations", require("../modules/destinations/destinations.api"));
router.get("/me/dashboard", requireAuth, wrapAsync(async (req, res) => res.json(await dashboard(req.user._id))));

module.exports = router;
