// /api/v1/admin — every route requires the admin role, checked on the server.
const express = require("express");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const { requireAdmin } = require("../../middleware/auth");
const { objectId } = require("../../middleware/params");
const admin = require("./admin.service");
const v = require("./admin.validation");
const vitals = require("../vitals/vitals.api");

router.use(requireAdmin);
router.get("/vitals", async (req, res) => res.json(await vitals.summary()));
router.param("id", objectId);

const done = (res) => res.json({ ok: true });

router.get("/stats", wrapAsync(async (req, res) => res.json(await admin.stats())));
router.get("/ai-usage", wrapAsync(async (req, res) => res.json({ days: await require("../ai/usage").report() })));
router.get("/users", wrapAsync(async (req, res) => res.json(await admin.listUsers(req.query))));
router.patch("/users/:id", v.validateUserUpdate, wrapAsync(async (req, res) => res.json({ user: await admin.updateUser(req.user, req.params.id, req.body) })));
router.delete("/users/:id", wrapAsync(async (req, res) => (await admin.deleteUser(req.user, req.params.id), done(res))));

router.get("/destinations", wrapAsync(async (req, res) => res.json(await admin.listDestinations())));
router.post("/destinations", v.validateDestination, wrapAsync(async (req, res) => res.status(201).json({ destination: await admin.createDestination(req.body) })));
router.put("/destinations/:slug", v.validateDestination, wrapAsync(async (req, res) => res.json({ destination: await admin.updateDestination(req.params.slug, req.body) })));
router.delete("/destinations/:slug", wrapAsync(async (req, res) => (await admin.deleteDestination(req.params.slug), done(res))));

router.get("/stays", wrapAsync(async (req, res) => res.json(await admin.listStays(req.query))));
router.delete("/stays/:id", wrapAsync(async (req, res) => (await admin.deleteStay(req.params.id), done(res))));
router.get("/reviews", wrapAsync(async (req, res) => res.json(await admin.listReviews(req.query))));
router.delete("/reviews/:id", wrapAsync(async (req, res) => (await admin.deleteReview(req.params.id), done(res))));

const reports = require("../community/reports.service");
router.get("/reports", wrapAsync(async (req, res) => res.json(await reports.open())));
router.post("/reports/:id", wrapAsync(async (req, res) => {
    const action = req.body?.action === "remove" ? "remove" : "dismiss";
    await reports.resolve(req.params.id, { action });
    done(res);
}));

router.get("/place-reviews", wrapAsync(async (req, res) => res.json(await admin.listPlaceReviews(req.query))));
router.delete("/place-reviews/:id", wrapAsync(async (req, res) => (await admin.deletePlaceReview(req.params.id), done(res))));

module.exports = router;
