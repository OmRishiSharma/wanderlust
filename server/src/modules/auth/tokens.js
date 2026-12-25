// One-time tokens (password reset, email verification). The raw token is only ever in the
// emailed link; the database stores a SHA-256 hash, so a leaked DB can't be used to reset accounts.
const crypto = require("crypto");

const hash = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

function createToken(ttlMs) {
    const token = crypto.randomBytes(32).toString("hex");
    return { token, hash: hash(token), expires: new Date(Date.now() + ttlMs) };
}

module.exports = { hash, createToken };
