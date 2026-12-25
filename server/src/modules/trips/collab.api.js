// Members, invitations, suggestions and votes. Mounted at /api/v1.
const express = require("express");
const Joi = require("joi");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const validate = require("../../middleware/validate");
const { requireAuth } = require("../../middleware/auth");
const { objectId } = require("../../middleware/params");
const { apiLimiter } = require("../../middleware/rateLimit");
const members = require("./members.service");

for (const name of ["tripId", "invitationId", "memberId", "suggestionId", "targetId"]) router.param(name, objectId);

const role = Joi.string().valid("viewer", "editor").required();
const inviting = apiLimiter(30, 60 * 60 * 1000);
const talking = apiLimiter(200, 10 * 60 * 1000);
const run = (action, status = 200) => [requireAuth, wrapAsync(async (req, res) => res.status(status).json(await action(req.params, req.user._id, req.body)))];
const body = (shape) => validate(Joi.object(shape));

router.get("/invitations", run(async (p, me) => ({ invitations: await members.myInvitations(me) })));
router.post("/invitations/:invitationId/accept", run((p, me) => members.accept(p.invitationId, me)));
router.delete("/invitations/:invitationId", run(async (p, me) => (await members.decline(p.invitationId, me), { ok: true })));

router.get("/trips/:tripId/members", run((p, me) => members.overview(p.tripId, me)));
router.post("/trips/:tripId/invitations", inviting, body({ username: Joi.string().trim().min(3).max(30).required(), role }), run((p, me, b) => members.invite(p.tripId, me, b), 201));
router.delete("/trips/:tripId/invitations/:invitationId", run((p, me) => members.cancelInvitation(p.tripId, me, p.invitationId)));
router.patch("/trips/:tripId/members/:memberId", body({ role }), run((p, me, b) => members.setRole(p.tripId, me, p.memberId, b)));
router.delete("/trips/:tripId/members/:memberId", run((p, me) => members.removeMember(p.tripId, me, p.memberId)));
router.post("/trips/:tripId/suggestions", talking, body({ text: Joi.string().trim().min(2).max(80).required(), note: Joi.string().trim().max(300).allow("") }), run((p, me, b) => members.suggest(p.tripId, me, b), 201));
router.delete("/trips/:tripId/suggestions/:suggestionId", run((p, me) => members.removeSuggestion(p.tripId, me, p.suggestionId)));
router.put("/trips/:tripId/votes/:targetId", talking, body({ on: Joi.boolean().required() }), run((p, me, b) => members.vote(p.tripId, me, p.targetId, b)));

module.exports = router;
