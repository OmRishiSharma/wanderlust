// Calls to the free travel services: a timeout, a small in-memory cache and, where a
// service asks for it, at most one request per second. Failures become a readable 502.
const config = require("../config");
const ExpressError = require("../utils/ExpressError");

const USER_AGENT = "WanderlustPortfolioApp/2.0";
const MAX_CACHED = 500;
const MAX_WAITING = 8;

const cache = new Map(); // url -> { at, ttl, value (a promise, so identical calls share it) }
const queues = new Map(); // service -> { tail, waiting }

// Runs tasks of one service one after another, spaced out.
function inTurn(service, task) {
    const q = queues.get(service) || { tail: Promise.resolve(), waiting: 0 };
    queues.set(service, q);
    if (q.waiting >= MAX_WAITING) throw new ExpressError(503, "That service is busy. Please try again in a few seconds.");
    q.waiting++;
    const run = q.tail.then(task);
    q.tail = run
        .catch(() => {})
        .then(() => new Promise((resolve) => setTimeout(resolve, config.travel.spacingMs)))
        .then(() => q.waiting--);
    return run;
}

async function request(url, label) {
    try {
        const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
        // 400 carries a reason the caller can use (for example "no route")
        if (!res.ok && res.status !== 400) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } catch (err) {
        console.warn(`[travel] ${label} failed: ${err.message}`);
        throw new ExpressError(502, `${label} is not answering right now. Please try again shortly.`);
    }
}

function getJson(url, { label, ttlMs, service }) {
    const hit = cache.get(url);
    if (hit && Date.now() - hit.at < hit.ttl) return hit.value;
    const value = service ? inTurn(service, () => request(url, label)) : request(url, label);
    cache.delete(url);
    cache.set(url, { at: Date.now(), ttl: ttlMs, value });
    if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value);
    value.catch(() => cache.delete(url)); // never keep a failure
    return value;
}

module.exports = { getJson };
