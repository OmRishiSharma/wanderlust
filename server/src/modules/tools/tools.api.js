// /api/v1/tools — maps and travel information. The server asks the outside services, so a
// visitor's browser and IP address are never sent to them (map images aside).
const express = require("express");
const Joi = require("joi");
const wrapAsync = require("../../utils/wrapAsync");
const ExpressError = require("../../utils/ExpressError");
const { requireAuth } = require("../../middleware/auth");
const { apiLimiter } = require("../../middleware/rateLimit");
const currency = require("../../services/currency");
const weather = require("./weather");
const routing = require("./routing");
const nearby = require("./nearby");
const places = require("./places");

const router = express.Router();
router.use(apiLimiter(120, 10 * 60 * 1000));

const lat = Joi.number().min(-90).max(90).required();
const lng = Joi.number().min(-180).max(180).required();
const code = Joi.string().uppercase().pattern(/^[A-Z]{3}$/).required();
const query = (req, schema) => {
    const { error, value } = schema.validate(req.query, { stripUnknown: true });
    if (error) throw new ExpressError(400, error.details[0].message.replace(/"/g, ""));
    return value;
};
const point = Joi.object({ lat, lng });

router.get("/weather", wrapAsync(async (req, res) => {
    const q = query(req, point);
    res.json(await weather.forecast(q.lat, q.lng));
}));

router.get("/nearby", wrapAsync(async (req, res) => {
    const q = query(req, point.keys({ radius: Joi.number().integer().min(1).max(10).default(5) }));
    res.json({ places: await nearby.sights(q.lat, q.lng, q.radius) });
}));

router.get("/places", requireAuth, wrapAsync(async (req, res) => {
    const { q } = query(req, Joi.object({ q: Joi.string().trim().min(2).max(120).required() }));
    res.json({ places: await places.search(q) });
}));

// points=lng,lat;lng,lat
router.get("/route", wrapAsync(async (req, res) => {
    const q = query(req, Joi.object({ points: Joi.string().max(600).required(), mode: Joi.string().valid(...routing.MODES).default("car") }));
    const points = q.points.split(";").map((p) => p.split(",").map(Number));
    const valid = points.every((p) => p.length === 2 && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90);
    if (!valid || points.length < 2 || points.length > routing.MAX_STOPS) {
        throw new ExpressError(400, `Give between 2 and ${routing.MAX_STOPS} points.`);
    }
    res.json(await routing.route(points, q.mode));
}));

router.get("/rates", wrapAsync(async (req, res) => {
    const q = query(req, Joi.object({ from: code, to: code, amount: Joi.number().min(0).max(1_000_000_000).default(1) }));
    await currency.ensureRates();
    res.json(currency.quote(q.from, q.to, q.amount));
}));

router.get("/currencies", wrapAsync(async (req, res) => {
    await currency.ensureRates();
    res.json({ currencies: currency.codes() });
}));

module.exports = router;
