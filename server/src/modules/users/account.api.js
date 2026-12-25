// /api/v1/account — everything here acts on the signed-in user only.
const express = require("express");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const { requireAuth } = require("../../middleware/auth");
const { apiLimiter } = require("../../middleware/rateLimit");
const { ensureToken } = require("../../middleware/csrf");
const { parseAvatar } = require("../../services/storage");
const { absoluteUrl } = require("../../utils/url");
const auth = require("../auth/auth.service");
const account = require("./account.service");
const { publicUser } = require("./users.service");
const v = require("./account.validation");

const sensitive = apiLimiter(20, 15 * 60 * 1000);
const uploads = apiLimiter(20, 60 * 60 * 1000);

router.use(requireAuth);

// Signs the current browser back in after sessionVersion changed (which ended all the others).
const keepSignedIn = (req, res, next, user) => {
    const { expires } = req.session.cookie;
    req.login(user, (err) => {
        if (err) return next(err);
        if (!expires) req.session.cookie.expires = false;
        res.json({ user: publicUser(user), csrfToken: ensureToken(req) });
    });
};

router.get("/profile", wrapAsync(async (req, res) => res.json(await account.getProfile(req.user._id))));
router.patch("/profile", v.validateProfileData, wrapAsync(async (req, res) => res.json(await account.updateProfile(req.user._id, req.body))));
router.post("/avatar", uploads, parseAvatar, wrapAsync(async (req, res) => res.json({ user: await account.setAvatar(req.user._id, req.file) })));
router.delete("/avatar", wrapAsync(async (req, res) => res.json({ user: await account.removeAvatar(req.user._id) })));

router.post("/password", sensitive, v.validatePasswordChange, wrapAsync(async (req, res, next) =>
    keepSignedIn(req, res, next, await account.changePassword(req.user._id, req.body))
));
router.post("/sessions/revoke", sensitive, wrapAsync(async (req, res, next) =>
    keepSignedIn(req, res, next, await account.revokeOtherSessions(req.user._id))
));
router.post("/email", sensitive, v.validateEmailChange, wrapAsync(async (req, res) => {
    const user = await account.changeEmail(req.user._id, req.body);
    auth.sendVerificationEmail(user, (t) => absoluteUrl(req, auth.verifyPath(t))).catch((e) =>
        console.error("verification email failed:", e.message)
    );
    res.json({ user: publicUser(user) });
}));
router.post("/delete", sensitive, v.validateDelete, wrapAsync(async (req, res, next) => {
    await account.deleteOwnAccount(req.user._id, req.body);
    req.logout((err) => (err ? next(err) : res.json({ user: null, csrfToken: ensureToken(req) })));
}));

module.exports = router;
