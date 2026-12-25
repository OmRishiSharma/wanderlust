// Per-IP limiters. `formLimiter` flashes a message and redirects (server-rendered pages);
// `apiLimiter` answers with the standard JSON error (see middleware/errors.js).
const rateLimit = require("express-rate-limit");
const config = require("../config");
const ExpressError = require("../utils/ExpressError");

const base = (limit, windowMs, handler) =>
    rateLimit({
        windowMs,
        limit,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        skip: () => config.isTest && !process.env.TEST_RATE_LIMIT,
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

module.exports = { formLimiter, apiLimiter };
