// URL helpers: absolute URLs behind a proxy, and open-redirect-safe "next" targets.
const config = require("../config");

// Public origin of the site. BASE_URL wins; otherwise derive it from the request
// (req.protocol is correct behind Vercel because `trust proxy` is enabled).
function baseUrl(req) {
    if (config.baseUrl) return config.baseUrl;
    // req.host honours X-Forwarded-Host when `trust proxy` is on (Vercel, Render, …)
    return `${req.protocol}://${req.host}`;
}

function absoluteUrl(req, pathAndQuery = "/") {
    return baseUrl(req) + (pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`);
}

// Only allow same-site relative paths. Rejects "//evil.com", "/\evil.com",
// "https://evil.com", "javascript:", control characters and absurd lengths.
function safeNext(value, fallback = "/listings") {
    if (typeof value !== "string") return fallback;
    if (value.length === 0 || value.length > 500) return fallback;
    if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
    // eslint-disable-next-line no-control-regex -- rejecting control characters is the point
    if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
    try {
        const u = new URL(value, "http://placeholder.invalid");
        // "/.//evil.com" normalises to "//evil.com", which a browser reads as another site
        if (u.host !== "placeholder.invalid" || u.pathname.startsWith("//")) return fallback;
        return u.pathname + u.search + u.hash;
    } catch {
        return fallback;
    }
}

// Same-site path of the page the visitor came from, used after form POSTs.
function refererPath(req, fallback = "") {
    if (!req.get("referer")) return fallback; // an empty Referer must not resolve to "/"
    try {
        const ref = new URL(req.get("referer"), `${req.protocol}://${req.get("host")}`);
        if (ref.host === req.get("host")) return safeNext(ref.pathname + ref.search, fallback);
    } catch {
        /* ignore */
    }
    return fallback;
}

module.exports = { baseUrl, absoluteUrl, safeNext, refererPath };
