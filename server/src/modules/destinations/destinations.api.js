// JSON endpoints, mounted at /api/v1/destinations.
const express = require("express");
const Joi = require("joi");
const wrapAsync = require("../../utils/wrapAsync");
const ExpressError = require("../../utils/ExpressError");
const { requireAuth } = require("../../middleware/auth");
const destinations = require("./destinations.service");

const router = express.Router();

const querySchema = Joi.object({
    q: Joi.string().trim().max(60).allow("").default(""),
    tag: Joi.string().trim().lowercase().max(30).allow("").default(""),
    sort: Joi.string()
        .valid(...Object.keys(destinations.SORTS))
        .default("popular"),
    month: Joi.number().integer().min(1).max(12).empty(""),
    limit: Joi.number().integer().min(1).max(50).default(50),
});

router.get(
    "/",
    wrapAsync(async (req, res) => {
        const { error, value } = querySchema.validate(req.query, { stripUnknown: true });
        if (error) throw new ExpressError(400, error.details[0].message.replace(/"/g, ""));
        res.json(await destinations.list(value, req.user));
    })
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

module.exports = router;
