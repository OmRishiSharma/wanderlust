// JSON auth endpoints for the React client, mounted at /api/v1/auth.
const express = require("express");
const passport = require("passport");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const ExpressError = require("../../utils/ExpressError");
const auth = require("./auth.service");
const { ensureToken } = require("../../middleware/csrf");
const { apiLimiter } = require("../../middleware/rateLimit");
const { validateSignup, validateLogin } = require("./auth.validation");
const { publicUser } = require("../users/users.service");
const { absoluteUrl } = require("../../utils/url");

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
            auth.sendVerificationEmail(user, (t) => absoluteUrl(req, `/verify/${t}`)).catch((e) =>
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
        req.login(user, (e) => (e ? next(e) : session(req, res)));
    })(req, res, next);
});

router.post("/logout", (req, res, next) => {
    req.logout((err) => (err ? next(err) : session(req, res)));
});

module.exports = router;
