// JSON auth endpoints for the React client, mounted at /api/v1/auth.
const express = require("express");
const passport = require("passport");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const ExpressError = require("../../utils/ExpressError");
const auth = require("./auth.service");
const { ensureToken } = require("../../middleware/csrf");
const { requireAuth } = require("../../middleware/auth");
const { apiLimiter } = require("../../middleware/rateLimit");
const realtime = require("../../realtime");
const { validateSignup, validateLogin, validateForgot, validateReset } = require("./auth.validation");
const { publicUser } = require("../users/users.service");
const { absoluteUrl } = require("../../utils/url");

const BAD_LINK = "That link is invalid or has expired. Please request a new one.";
const resetLimiter = apiLimiter(10, 60 * 60 * 1000);
const loginLimiter = apiLimiter(20, 15 * 60 * 1000);
const signupLimiter = apiLimiter(10, 60 * 60 * 1000);

// Logging in or out regenerates the session, so the client needs the new CSRF token.
const session = (req, res, status = 200) =>
    res.status(status).json({ user: publicUser(req.user), csrfToken: ensureToken(req) });

router.get("/me", (req, res) => res.json({ user: publicUser(req.user) }));

router.post(
    "/register",
    signupLimiter,
    validateSignup,
    wrapAsync(async (req, res, next) => {
        const { user, error } = await auth.register(req.body);
        if (error) throw new ExpressError(409, error);
        req.login(user, (err) => {
            if (err) return next(err);
            auth.sendVerificationEmail(user, (t) => absoluteUrl(req, auth.verifyPath(t))).catch((e) =>
                console.error("verification email failed:", e.message)
            );
            session(req, res, 201);
        });
    })
);

router.post("/login", loginLimiter, validateLogin, (req, res, next) => {
    passport.authenticate("local", (err, user, info) => {
        if (err) return next(err);
        if (!user) return next(new ExpressError(401, (info && info.message) || "Incorrect username or password."));
        req.login(user, (e) => {
            if (e) return next(e);
            if (req.body.remember === false) req.session.cookie.expires = false; // ends with the browser
            session(req, res);
        });
    })(req, res, next);
});

// Always the same answer, so it can't be used to find out which emails are registered.
router.post("/forgot", resetLimiter, validateForgot, wrapAsync(async (req, res) => {
    await auth.requestPasswordReset(req.body.email, (t) => absoluteUrl(req, auth.resetPath(t)));
    res.json({ ok: true });
}));
router.post("/reset/:token", resetLimiter, validateReset, wrapAsync(async (req, res) => {
    if (!(await auth.resetPassword(req.params.token, req.body.password))) throw new ExpressError(400, BAD_LINK);
    res.json({ ok: true, csrfToken: ensureToken(req) });
}));
router.post("/verify/resend", requireAuth, resetLimiter, wrapAsync(async (req, res) => {
    if (!req.user.emailVerified) await auth.sendVerificationEmail(req.user, (t) => absoluteUrl(req, auth.verifyPath(t)));
    res.json({ ok: true });
}));
router.post("/verify/:token", wrapAsync(async (req, res) => {
    if (!(await auth.verifyEmail(req.params.token))) throw new ExpressError(400, BAD_LINK);
    res.json({ ok: true });
}));

router.post("/logout", (req, res, next) => {
    realtime.endSession(req.sessionID);
    req.logout((err) => (err ? next(err) : session(req, res)));
});

module.exports = router;
