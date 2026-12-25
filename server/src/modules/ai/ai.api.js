// /api/v1/ai — WanderAI conversations. Signed-in travellers only.
const express = require("express");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const { requireAuth } = require("../../middleware/auth");
const { objectId } = require("../../middleware/params");
const { apiLimiter } = require("../../middleware/rateLimit");
const ai = require("./ai.service");
const v = require("./ai.validation");

router.use(requireAuth);
router.param("conversationId", objectId);
router.param("messageId", objectId);

const talking = apiLimiter(12, 60 * 1000);
const me = (req) => req.user._id;

router.get("/status", wrapAsync(async (req, res) => res.json(await ai.status(me(req)))));
router.get("/conversations", wrapAsync(async (req, res) => res.json({ conversations: await ai.list(me(req)) })));
router.post("/conversations", apiLimiter(30, 60 * 60 * 1000), wrapAsync(async (req, res) => res.status(201).json({ conversation: await ai.create(me(req)) })));
router.get("/conversations/:conversationId", wrapAsync(async (req, res) => res.json({ conversation: await ai.get(req.params.conversationId, me(req)) })));
router.delete("/conversations/:conversationId", wrapAsync(async (req, res) => {
    await ai.remove(req.params.conversationId, me(req));
    res.json({ ok: true });
}));
router.post("/conversations/:conversationId/messages", talking, v.validateMessage, wrapAsync(async (req, res) => res.json(await ai.send(req.params.conversationId, me(req), req.body))));
router.post("/conversations/:conversationId/messages/:messageId/save", v.validateSave, wrapAsync(async (req, res) => {
    const { conversationId, messageId } = req.params;
    res.status(201).json({ trip: await ai.savePlan(conversationId, messageId, me(req), req.body) });
}));
router.post("/conversations/:conversationId/messages/:messageId/apply", wrapAsync(async (req, res) => {
    res.json({ trip: await ai.applyChanges(req.params.conversationId, req.params.messageId, me(req)) });
}));

module.exports = router;
