const ExpressError = require("../utils/ExpressError");
const { safeNext, refererPath } = require("../utils/url");

const isAdmin = (user) => Boolean(user && user.role === "admin");

// Anonymous visitors are 302-redirected to /login?next=<where they were going>.
module.exports.isLoggedIn = (req, res, next) => {
    if (req.isAuthenticated()) return next();
    const target = req.method === "GET" || req.method === "HEAD" ? safeNext(req.originalUrl, "") : refererPath(req);
    req.session.returnTo = target || undefined;
    res.set("X-Robots-Tag", "noindex");
    req.flash("error", "Please log in to continue.");
    res.redirect(target ? `/login?next=${encodeURIComponent(target)}` : "/login");
};

// Mark pages that must not appear in search results (private, per-user).
module.exports.noindex = (req, res, next) => {
    res.set("X-Robots-Tag", "noindex, nofollow");
    res.locals.noindex = true;
    next();
};

// passport clears the session on login, so copy the redirect target into res.locals first.
module.exports.saveReturnTo = (req, res, next) => {
    const target = safeNext(req.body && req.body.next, "") || safeNext(req.query.next, "") || safeNext(req.session.returnTo, "");
    if (target) res.locals.returnTo = target;
    next();
};

// JSON API guard: 401 instead of a redirect.
module.exports.requireAuth = (req, res, next) =>
    req.isAuthenticated() ? next() : next(new ExpressError(401, "Please log in to continue."));

module.exports.isAdmin = isAdmin;

// JSON API guard for platform management: 401 when signed out, 403 without the role.
module.exports.requireAdmin = (req, res, next) => {
    if (!req.isAuthenticated()) return next(new ExpressError(401, "Please log in to continue."));
    next(isAdmin(req.user) ? undefined : new ExpressError(403, "Administrators only."));
};
