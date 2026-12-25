// JSON endpoints, mounted at /api/v1/destinations.
const express = require("express");
const Joi = require("joi");
const wrapAsync = require("../../utils/wrapAsync");
const ExpressError = require("../../utils/ExpressError");
const validate = require("../../middleware/validate");
const { parseImages } = require("../../services/storage");
const { requireAuth } = require("../../middleware/auth");
const { objectId } = require("../../middleware/params");
const { apiLimiter } = require("../../middleware/rateLimit");
const destinations = require("./destinations.service");

const router = express.Router();
router.param("reviewId", objectId);

const optional = (schema) => schema.empty("");
const querySchema = Joi.object({
    q: Joi.string().trim().max(60).allow("").default(""),
    tag: optional(Joi.string().trim().lowercase().max(30)),
    country: optional(Joi.string().trim().max(80)),
    month: optional(Joi.number().integer().min(1).max(12)),
    season: optional(Joi.string().valid(...Object.keys(destinations.SEASONS))),
    maxCost: optional(Joi.number().integer().min(1).max(10000000)),
    minRating: optional(Joi.number().min(1).max(5)),
    sort: Joi.string()
        .valid(...Object.keys(destinations.SORTS))
        .default("popular"),
    page: Joi.number().integer().min(1).max(10000).default(1),
    limit: Joi.number().integer().min(1).max(200).default(12),
});
const reviewSchema = Joi.object({ rating: Joi.number().integer().min(1).max(5).required(), comment: Joi.string().trim().min(3).max(1000).required() });
const editSchema = reviewSchema.keys({ remove: Joi.alternatives(Joi.array().items(Joi.string().max(500)).max(4), Joi.string().max(500)) });
const ratingSchema = Joi.object({ name: Joi.string().max(120).required(), rating: Joi.number().integer().min(1).max(5).required() });

router.get(
    "/",
    wrapAsync(async (req, res) => {
        const { error, value } = querySchema.validate(req.query, { stripUnknown: true });
        if (error) throw new ExpressError(400, error.details[0].message.replace(/"/g, ""));
        res.json(await destinations.list(value, req.user));
    })
);
router.get(
    "/suggest",
    wrapAsync(async (req, res) => res.json({ suggestions: await destinations.suggest(String(req.query.q || "").trim().slice(0, 60)) }))
);
router.get(
    "/:slug",
    wrapAsync(async (req, res) => res.json(await destinations.detail(req.params.slug, req.user)))
);
router.post(
    "/:slug/save",
    requireAuth,
    wrapAsync(async (req, res) => res.json({ saved: await destinations.toggleSaved(req.params.slug, req.user) }))
);
const writing = apiLimiter(15, 60 * 60 * 1000);
router.post("/:slug/reviews", requireAuth, writing, parseImages, validate(reviewSchema), wrapAsync(async (req, res) => {
    await destinations.addReview(req.params.slug, req.user, req.body, req.files);
    res.status(201).json({ ok: true });
}));
router.patch("/:slug/reviews/:reviewId", requireAuth, writing, parseImages, validate(editSchema), wrapAsync(async (req, res) => {
    await destinations.editReview(req.params.slug, req.params.reviewId, req.user, req.body, req.files);
    res.json({ ok: true });
}));
router.put("/:slug/attractions/rating", requireAuth, apiLimiter(100, 60 * 60 * 1000), validate(ratingSchema), wrapAsync(async (req, res) => {
    res.json(await destinations.rateAttraction(req.params.slug, req.user, req.body));
}));
router.delete(
    "/:slug/reviews/:reviewId",
    requireAuth,
    wrapAsync(async (req, res) => {
        await destinations.removeReview(req.params.slug, req.params.reviewId, req.user);
        res.json({ ok: true });
    })
);

module.exports = router;
