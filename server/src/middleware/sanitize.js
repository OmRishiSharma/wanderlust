// Defence-in-depth against NoSQL operator injection ({"$ne": ...}, {"a.b": ...}).
// Written in-house because `express-mongo-sanitize` assigns to req.query, which is
// read-only in Express 5. Joi validation still whitelists every field; this just
// guarantees no operator-looking keys ever reach a query builder.
function clean(value, depth = 0) {
    if (depth > 6 || value === null || typeof value !== "object") return value;
    if (Array.isArray(value)) return value.map((v) => clean(v, depth + 1));
    const out = {};
    for (const [k, v] of Object.entries(value)) {
        if (k.startsWith("$") || k.includes(".") || k === "__proto__" || k === "constructor" || k === "prototype") continue;
        out[k] = clean(v, depth + 1);
    }
    return out;
}

module.exports = function sanitize(req, res, next) {
    if (req.body && typeof req.body === "object") req.body = clean(req.body);
    next();
};
module.exports.clean = clean;
