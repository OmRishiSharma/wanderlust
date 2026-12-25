// /api/v1/community — reading is open to everyone, writing needs an account.
const express = require("express");
const Joi = require("joi");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const ExpressError = require("../../utils/ExpressError");
const validate = require("../../middleware/validate");
const { requireAuth } = require("../../middleware/auth");
const { objectId } = require("../../middleware/params");
const { apiLimiter } = require("../../middleware/rateLimit");
const { parseImages } = require("../../services/storage");
const { REPORTABLE } = require("./social.models");
const community = require("./community.service");
const reports = require("./reports.service");

router.param("postId", objectId);
router.param("commentId", objectId);

const posting = apiLimiter(20, 60 * 60 * 1000);
const talking = apiLimiter(60, 10 * 60 * 1000);
const tapping = apiLimiter(200, 10 * 60 * 1000);
const reporting = apiLimiter(20, 60 * 60 * 1000);

const fields = {
    type: Joi.string().valid("post", "blog"),
    title: Joi.string().trim().min(3).max(160),
    body: Joi.string().trim().min(3).max(40000),
    destination: Joi.string().trim().lowercase().max(80).allow(""),
};
const newPost = Joi.object({ ...fields, type: fields.type.default("post"), title: fields.title.required(), body: fields.body.required() });
const editPost = Joi.object({ ...fields, remove: Joi.alternatives(Joi.array().items(Joi.string().max(500)).max(6), Joi.string().max(500)) });
const toggle = validate(Joi.object({ on: Joi.boolean().required() }));

const listing = Joi.object({
    feed: Joi.string().valid("latest", "following").default("latest"),
    author: Joi.string().max(30),
    destination: Joi.string().lowercase().max(80),
    page: Joi.number().integer().min(1).max(1000).default(1),
});

router.get("/posts", wrapAsync(async (req, res) => {
    const { error, value } = listing.validate(req.query, { stripUnknown: true });
    if (error) throw new ExpressError(400, error.details[0].message.replace(/"/g, ""));
    res.json(await community.list(value, req.user));
}));
router.get("/posts/:postId", wrapAsync(async (req, res) => res.json(await community.get(req.params.postId, req.user))));
router.post("/posts", requireAuth, posting, parseImages, validate(newPost), wrapAsync(async (req, res) => res.status(201).json(await community.create(req.user, req.body, req.files))));
router.patch("/posts/:postId", requireAuth, posting, parseImages, validate(editPost), wrapAsync(async (req, res) => res.json(await community.update(req.params.postId, req.user, req.body, req.files))));
router.delete("/posts/:postId", requireAuth, wrapAsync(async (req, res) => {
    await community.remove(req.params.postId, req.user);
    res.json({ ok: true });
}));
router.put("/posts/:postId/like", requireAuth, tapping, toggle, wrapAsync(async (req, res) => res.json(await community.like(req.params.postId, req.user, req.body))));
router.post("/posts/:postId/comments", requireAuth, talking, validate(Joi.object({ text: Joi.string().trim().min(1).max(1000).required() })), wrapAsync(async (req, res) => res.status(201).json(await community.comment(req.params.postId, req.user, req.body))));
router.delete("/posts/:postId/comments/:commentId", requireAuth, wrapAsync(async (req, res) => res.json(await community.removeComment(req.params.postId, req.params.commentId, req.user))));

router.get("/travellers/:username", wrapAsync(async (req, res) => res.json(await community.profile(String(req.params.username), req.user))));
router.put("/travellers/:username/follow", requireAuth, tapping, toggle, wrapAsync(async (req, res) => res.json(await community.follow(String(req.params.username), req.user, req.body))));

const reportShape = Joi.object({ kind: Joi.string().valid(...REPORTABLE).required(), id: Joi.string().hex().length(24).required(), reason: Joi.string().trim().min(3).max(300).required() });
router.post("/reports", requireAuth, reporting, validate(reportShape), wrapAsync(async (req, res) => {
    await reports.report(req.user._id, req.body);
    res.status(201).json({ ok: true });
}));

module.exports = router;
