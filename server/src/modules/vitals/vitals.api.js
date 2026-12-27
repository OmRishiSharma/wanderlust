const express = require("express");
const Joi = require("joi");
const WebVital = require("./vitals.model");
const validate = require("../../middleware/validate");
const wrapAsync = require("../../utils/wrapAsync");
const { quietLimiter } = require("../../middleware/rateLimit");

const METRICS = ["CLS", "INP", "LCP", "FCP", "TTFB"];
// a fixed list, so no address (with its ids or tokens) is ever stored
const PAGES = ["home", "explore", "destinations", "trips", "community", "assistant", "tools", "dashboard", "other"];
const DAYS = 28;

const sample = Joi.object({
    metric: Joi.string().valid(...METRICS).required(),
    rating: Joi.string().valid("good", "needs-improvement", "poor").required(),
    page: Joi.string().max(30).required(),
});

const day = (date) => date.toISOString().slice(0, 10);

const router = express.Router();

// Sent by the browser as a page is left, without a CSRF token (see middleware/csrf.js).
router.post("/", quietLimiter(100, 10 * 60 * 1000), validate(sample), wrapAsync(async (req, res) => {
    const { metric, rating, page } = req.body;
    await WebVital.updateOne(
        { day: day(new Date()), metric, page: PAGES.includes(page) ? page : "other" },
        { $inc: { [rating === "needs-improvement" ? "needs" : rating]: 1 } },
        { upsert: true }
    );
    res.status(204).end();
}));

async function summary() {
    const since = day(new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000));
    const rows = await WebVital.aggregate([
        { $match: { day: { $gte: since } } },
        { $group: { _id: { metric: "$metric", page: "$page" }, good: { $sum: "$good" }, needs: { $sum: "$needs" }, poor: { $sum: "$poor" } } },
        { $sort: { "_id.metric": 1, "_id.page": 1 } },
    ]);
    return {
        days: DAYS,
        items: rows.map(({ _id, good, needs, poor }) => {
            const samples = good + needs + poor;
            return { ..._id, samples, good: Math.round((good / samples) * 100), poor: Math.round((poor / samples) * 100) };
        }),
    };
}

module.exports = { router, summary };
