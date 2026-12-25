// Content-hashed asset URLs: asset("/css/main.css") -> "/css/main.css?v=3fa9c1d2e0".
// The hash changes whenever the file changes, so browsers can cache the URL for a
// year (see staticHeaders in app.js) and still pick up new releases immediately.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("../config");

const PUBLIC_DIR = path.join(__dirname, "..", "..", "public");
const cache = new Map();

function asset(urlPath) {
    const file = path.join(PUBLIC_DIR, urlPath);
    try {
        const hit = cache.get(urlPath);
        // In production files never change while running; in dev re-hash when the mtime changes.
        const mtime = config.isProd ? 0 : fs.statSync(file).mtimeMs;
        if (hit && hit.mtime === mtime) return hit.url;
        const hash = crypto.createHash("md5").update(fs.readFileSync(file)).digest("hex").slice(0, 10);
        const url = `${urlPath}?v=${hash}`;
        cache.set(urlPath, { mtime, url });
        return url;
    } catch {
        return urlPath;
    }
}

module.exports = { asset };
