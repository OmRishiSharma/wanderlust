const ExpressError = require("../utils/ExpressError");

// Builds a middleware that validates + sanitises req.body against a Joi schema.
// Unknown keys (e.g. _csrf, injected fields) are stripped, values are coerced.
const validate = (schema) => (req, res, next) => {
    const { error, value } = schema.validate(req.body || {}, {
        abortEarly: false,
        stripUnknown: true,
        convert: true,
    });
    if (error) {
        const details = error.details.map((d) => ({ field: d.path.join("."), message: d.message.replace(/"/g, "") }));
        const err = new ExpressError(400, details.map((d) => d.message).join(". "));
        err.details = details;
        throw err;
    }
    req.body = value;
    next();
};

module.exports = validate;
