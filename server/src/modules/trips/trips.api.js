// /api/v1/trips — the signed-in traveller's own trips.
const express = require("express");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const { requireAuth } = require("../../middleware/auth");
const { objectId } = require("../../middleware/params");
const { apiLimiter } = require("../../middleware/rateLimit");
const trips = require("./trips.service");
const v = require("./trips.validation");
const { findFor } = require("./access");
const { MODES } = require("../tools/routing");

router.use(requireAuth);
router.param("tripId", objectId);
router.param("dayId", objectId);
router.param("activityId", objectId);

const creating = apiLimiter(60, 60 * 60 * 1000);
const trip = (run, status = 200) => wrapAsync(async (req, res) => res.status(status).json({ trip: await run(req, req.params, req.user._id) }));

router.get("/", wrapAsync(async (req, res) => res.json({ trips: await trips.list(req.user._id) })));
router.post("/", creating, v.validateTrip, trip((req, p, me) => trips.create(me, req.body), 201));
router.get("/:tripId", trip(async (req, p, me) => trips.view(await findFor(p.tripId, me, "viewer"))));
router.patch("/:tripId", v.validateTripUpdate, trip((req, p, me) => trips.update(p.tripId, me, req.body)));
router.delete("/:tripId", wrapAsync(async (req, res) => {
    await trips.remove(req.params.tripId, req.user._id);
    res.json({ ok: true });
}));
router.post("/:tripId/duplicate", creating, trip((req, p, me) => trips.duplicate(p.tripId, me), 201));
router.post("/:tripId/share", wrapAsync(async (req, res) => res.json(await trips.share(req.params.tripId, req.user._id))));
router.delete("/:tripId/share", wrapAsync(async (req, res) => {
    await trips.unshare(req.params.tripId, req.user._id);
    res.json({ ok: true });
}));

router.patch("/:tripId/days/:dayId", v.validateDay, trip((req, p, me) => trips.renameDay(p.tripId, p.dayId, me, req.body)));
router.put("/:tripId/days/:dayId/order", v.validateOrder, trip((req, p, me) => trips.reorderDay(p.tripId, p.dayId, me, req.body)));
router.get("/:tripId/days/:dayId/route", apiLimiter(60, 10 * 60 * 1000), wrapAsync(async (req, res) => {
    const mode = MODES.includes(req.query.mode) ? req.query.mode : "car";
    res.json(await trips.dayRoute(req.params.tripId, req.params.dayId, req.user._id, mode));
}));
router.post("/:tripId/days/:dayId/activities", v.validateActivity, trip((req, p, me) => trips.addActivity(p.tripId, p.dayId, me, req.body), 201));
router.patch("/:tripId/activities/:activityId", v.validateActivityUpdate, trip((req, p, me) => trips.updateActivity(p.tripId, p.activityId, me, req.body)));
router.delete("/:tripId/activities/:activityId", trip((req, p, me) => trips.removeActivity(p.tripId, p.activityId, me)));
router.put("/:tripId/activities/:activityId/position", v.validatePosition, trip((req, p, me) => trips.moveActivity(p.tripId, p.activityId, me, req.body)));

module.exports = router;
