const express = require("express");
const passport = require("passport");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const controller = require("./auth.controller");
const { isLoggedIn, saveReturnTo } = require("../../middleware/auth");
const { formLimiter } = require("../../middleware/rateLimit");
const { validateSignup, validateForgot, validateReset } = require("./auth.validation");

// Slow down password guessing / account spam / reset-email abuse.
const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";
const loginLimiter = formLimiter(20, 15 * 60 * 1000, TOO_MANY, "/login");
const signupLimiter = formLimiter(10, 60 * 60 * 1000, TOO_MANY, "/signup");
const resetLimiter = formLimiter(5, 60 * 60 * 1000, TOO_MANY, "/forgot");
const verifyLimiter = formLimiter(5, 60 * 60 * 1000, TOO_MANY, "/profile");

router.get("/signup", controller.signupForm);
router.post("/signup", signupLimiter, validateSignup, wrapAsync(controller.signup));

router.get("/login", controller.loginForm);
router.post(
    "/login",
    loginLimiter,
    saveReturnTo,
    (req, res, next) => {
        passport.authenticate("local", (err, user, info) => {
            if (err) return next(err);
            if (!user) {
                req.flash("error", (info && info.message) || "Incorrect username or password.");
                const n = res.locals.returnTo;
                return res.redirect(n ? `/login?next=${encodeURIComponent(n)}` : "/login");
            }
            // passport 0.7 regenerates the session here (prevents session fixation)
            req.login(user, (e) => (e ? next(e) : next()));
        })(req, res, next);
    },
    controller.login
);
router.post("/auth/firebase", loginLimiter, saveReturnTo, wrapAsync(controller.firebaseAuth));
router.post("/logout", controller.logout);

// password reset + email verification
router.get("/forgot", controller.forgotForm);
router.post("/forgot", resetLimiter, validateForgot, wrapAsync(controller.forgot));
router.get("/reset/:token", wrapAsync(controller.resetForm));
router.post("/reset/:token", resetLimiter, validateReset, wrapAsync(controller.reset));
router.get("/verify/:token", wrapAsync(controller.verify));
router.post("/verify/resend", isLoggedIn, verifyLimiter, wrapAsync(controller.resendVerification));

module.exports = router;
