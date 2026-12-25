// Multi-currency display. Every listing stores its price in its own base currency;
// visitors pick INR / USD / EUR and prices are converted for display with cached
// exchange rates (live from open.er-api.com, falling back to built-in approximations).
const config = require("../config");
const ExpressError = require("../utils/ExpressError");

const SUPPORTED = ["INR", "USD", "EUR"];
const SYMBOLS = { INR: "₹", USD: "$", EUR: "€" };
const LOCALES = { INR: "en-IN", USD: "en-US", EUR: "en-IE" };

// Units of each currency per 1 USD. Only used until a live fetch succeeds (or if it fails).
const FALLBACK_RATES = { USD: 1, INR: 88, EUR: 0.92 };
const TTL_MS = 12 * 60 * 60 * 1000;

// `rates` holds the currencies prices are stored in; `all` every currency, for the converter.
const state = { rates: { ...FALLBACK_RATES }, all: { ...FALLBACK_RATES }, fetchedAt: 0, updatedAt: null, source: "fallback", pending: null };

async function fetchRates() {
    const res = await fetch(`${config.travel.ratesUrl}/v6/latest/USD`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) throw new Error(`rates HTTP ${res.status}`);
    const data = await res.json();
    if (data.result !== "success" || !data.rates) throw new Error("bad rates payload");
    const next = {};
    for (const c of SUPPORTED) {
        if (!(data.rates[c] > 0)) throw new Error(`missing rate for ${c}`);
        next[c] = data.rates[c];
    }
    state.rates = next;
    state.all = data.rates;
    // when the provider published these rates, not when we fetched them
    state.updatedAt = data.time_last_update_unix ? new Date(data.time_last_update_unix * 1000).toISOString() : null;
    state.fetchedAt = Date.now();
    state.source = "live";
}

// Refresh when stale. The first call on a cold instance waits briefly; later refreshes
// happen in the background so no request is ever slowed by the exchange-rate API.
async function ensureRates() {
    if (config.isTest && !process.env.RATES_URL) return;
    const stale = Date.now() - state.fetchedAt > TTL_MS;
    if (!stale) return;
    if (!state.pending) {
        state.pending = fetchRates()
            .catch(() => {
                state.fetchedAt = Date.now() - TTL_MS + 5 * 60 * 1000; // retry in ~5 minutes
            })
            .finally(() => {
                state.pending = null;
            });
    }
    if (state.source === "fallback" && state.fetchedAt === 0) await state.pending;
}

function convert(amount, from = "INR", to = "INR", rates = state.rates) {
    const n = Number(amount) || 0;
    if (from === to) return n;
    if (!rates[from] || !rates[to]) return n;
    return (n / rates[from]) * rates[to];
}

// One conversion with the date of the rate. Without live rates only the built-in
// approximations are available, and the answer says so.
function quote(from, to, amount = 1) {
    const rates = state.all;
    if (!(rates[from] > 0) || !(rates[to] > 0)) {
        if (state.source === "live") throw new ExpressError(400, "That currency is not available.");
        throw new ExpressError(503, "Live exchange rates are unavailable right now. Please try again later.");
    }
    const rate = rates[to] / rates[from];
    return { from, to, amount, rate, converted: amount * rate, updatedAt: state.updatedAt, live: state.source === "live" };
}

const codes = () => Object.keys(state.all).sort();

function format(amount, currency = "INR") {
    return new Intl.NumberFormat(LOCALES[currency] || "en-IN", {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
    }).format(Math.round(amount));
}

// Reads the "cur" cookie without needing cookie-parser.
function currencyFromRequest(req) {
    const m = /(?:^|;\s*)cur=([A-Z]{3})(?:;|$)/.exec(req.headers.cookie || "");
    return m && SUPPORTED.includes(m[1]) ? m[1] : "INR";
}

module.exports = { SUPPORTED, SYMBOLS, LOCALES, convert, quote, codes, format, ensureRates, currencyFromRequest, state, FALLBACK_RATES };
