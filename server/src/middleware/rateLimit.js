// Per-IP limiters. `formLimiter` flashes a message and redirects (server-rendered pages);
// `apiLimiter` answers with the standard JSON error (see middleware/errors.js).
const rateLimit = require("express-rate-limit");
const config = require("../config");
const ExpressError = require("../utils/ExpressError");

// Off in the server tests, and for the browser tests, which sign up and click far more than one
// address may. The switch is ignored in production.
const limitsOff = () => (config.isTest && !process.env.TEST_RATE_LIMIT) || (!config.isProd && process.env.DISABLE_RATE_LIMIT === "1");

const base = (limit, windowMs, handler) =>
    rateLimit({
        windowMs,
        limit,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        skip: limitsOff,
        handler,
    });

const formLimiter = (limit, windowMs, message, redirectTo) =>
    base(limit, windowMs, (req, res) => {
        req.flash("error", message);
        res.redirect(typeof redirectTo === "function" ? redirectTo(req) : redirectTo);
    });

const apiLimiter = (limit, windowMs) =>
    base(limit, windowMs, (req, res, next) =>
        next(new ExpressError(429, "Too many attempts. Please wait a few minutes and try again."))
    );

// For background reports: over the limit they are dropped without an error in the visitor's console.
const quietLimiter = (limit, windowMs) => base(limit, windowMs, (req, res) => res.status(204).end());

module.exports = { formLimiter, apiLimiter, quietLimiter, limitsOff };
