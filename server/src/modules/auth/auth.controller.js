const realtime = require("../../realtime");
// HTML auth pages: translate requests into auth.service calls, then flash + redirect.
const auth = require("./auth.service");
const { safeNext, absoluteUrl } = require("../../utils/url");

const withNext = (path, next) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);
const verifyLink = (req) => (token) => absoluteUrl(req, `/verify/${token}`);

module.exports.signupForm = (req, res) =>
    res.render("auth/signup", { title: "Create your account", next: safeNext(req.query.next, ""), noindex: true });

module.exports.signup = async (req, res, next) => {
    const target = safeNext(req.body.next || req.session.returnTo, "/listings");
    const { user, error } = await auth.register(req.body);
    if (error) {
        req.flash("error", error);
        return res.redirect(withNext("/signup", target !== "/listings" ? target : ""));
    }
    req.login(user, (err) => {
        if (err) return next(err);
        auth.sendVerificationEmail(user, verifyLink(req)).catch((e) => console.error("verification email failed:", e.message));
        req.flash("success", `Welcome to Wanderlust, ${user.username}! We've sent a verification link to ${user.email}.`);
        res.redirect(target);
    });
};

module.exports.loginForm = (req, res) => {
    if (req.user) return res.redirect(safeNext(req.query.next, "/listings"));
    res.render("auth/login", { title: "Log in", next: safeNext(req.query.next, ""), noindex: true });
};

// passport.authenticate() has already run (see auth.routes.js).
module.exports.login = (req, res) => {
    req.flash("success", `Welcome back, ${req.user.username}!`);
    res.redirect(safeNext(res.locals.returnTo, "/listings"));
};

module.exports.logout = (req, res, next) => {
    realtime.endSession(req.sessionID);
    req.logout((err) => {
        if (err) return next(err);
        req.flash("success", "You've been logged out.");
        res.redirect("/listings"); // a server page, so the goodbye message is shown
    });
};

module.exports.firebaseAuth = async (req, res, next) => {
    const { idToken } = req.body;
    if (typeof idToken !== "string" || !idToken) return res.status(400).json({ error: "Missing Firebase ID token." });
    try {
        const { user, status, error } = await auth.signInWithGoogle(idToken);
        if (error) return res.status(status).json({ error });
        const target = safeNext(req.body.next || req.session.returnTo, "/listings");
        req.login(user, (err) => {
            if (err) return next(err);
            req.flash("success", `Welcome, ${user.username}!`);
            res.json({ ok: true, redirect: target });
        });
    } catch (err) {
        if (err.status === 401) return res.status(401).json({ error: err.message });
        next(err);
    }
};

module.exports.forgotForm = (req, res) => res.render("auth/forgot", { title: "Reset your password", noindex: true });

module.exports.forgot = async (req, res) => {
    await auth.requestPasswordReset(req.body.email, (token) => absoluteUrl(req, `/reset/${token}`));
    req.flash("success", "If an account exists for that email, a reset link is on its way. It expires in 1 hour.");
    res.redirect("/login");
};

const badResetLink = (req, res) => {
    req.flash("error", "That reset link is invalid or has expired. Please request a new one.");
    return res.redirect("/forgot");
};

module.exports.resetForm = async (req, res) => {
    if (!(await auth.findByResetToken(req.params.token))) return badResetLink(req, res);
    res.render("auth/reset", { title: "Choose a new password", token: req.params.token, noindex: true });
};

module.exports.reset = async (req, res) => {
    if (!(await auth.resetPassword(req.params.token, req.body.password))) return badResetLink(req, res);
    req.flash("success", "Password updated. Please log in with your new password.");
    res.redirect("/login");
};

module.exports.verify = async (req, res) => {
    if (await auth.verifyEmail(req.params.token)) req.flash("success", "Email verified. Thanks!");
    else req.flash("error", "That verification link is invalid or has expired.");
    res.redirect(req.user ? "/profile" : "/login");
};

module.exports.resendVerification = async (req, res) => {
    if (req.user.emailVerified) {
        req.flash("success", "Your email is already verified.");
        return res.redirect("/profile");
    }
    try {
        await auth.sendVerificationEmail(req.user, verifyLink(req));
        req.flash("success", `Verification link sent to ${req.user.email}.`);
    } catch (e) {
        console.error("verification email failed:", e.message);
        req.flash("error", "We couldn't send the email right now. Please try again later.");
    }
    res.redirect("/profile");
};
