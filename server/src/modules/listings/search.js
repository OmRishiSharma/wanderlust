// Pure helpers that turn query-string input into (a) a safe MongoDB filter + sort and
// (b) a *normalised* parameter set. The controller compares the normalised params with
// what the visitor actually sent and 301-redirects when they differ, so a URL always
// describes exactly the content shown (no silent "page=999 shows the last page").
const { CATEGORIES } = require("./listing.model");
const { validateStay } = require("../bookings/booking.rules");

const SORTS = {
    // _id is a unique tie-breaker so ordering (and therefore pagination) is stable
    newest: { createdAt: -1, _id: -1 },
    price_asc: { price: 1, _id: 1 },
    price_desc: { price: -1, _id: 1 },
    rating: { avgRating: -1, reviewCount: -1, _id: 1 },
};

const SORT_LABELS = {
    newest: "Newest",
    rating: "Top rated",
    price_asc: "Price: low to high",
    price_desc: "Price: high to low",
};

// Order matters: it is the order used when building canonical URLs.
const PARAM_KEYS = ["q", "category", "minPrice", "maxPrice", "checkIn", "checkOut", "guests", "sort", "page"];
const MAX_PRICE = 10_000_000;
const MAX_TOKENS = 6;

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Query-string values can arrive as arrays/objects (?q[$ne]=x), so always coerce.
const str = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 100) : "");

function price(v) {
    const s = str(v);
    if (s === "") return null;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 && n <= MAX_PRICE ? Math.round(n * 100) / 100 : null;
}

function parseListingQuery(query = {}, { now = new Date() } = {}) {
    const q = str(query.q);
    const categoryRaw = str(query.category);
    // be forgiving about case: "beach" -> "Beach"
    const category = CATEGORIES.find((c) => c.toLowerCase() === categoryRaw.toLowerCase()) || "";
    let minPrice = price(query.minPrice);
    let maxPrice = price(query.maxPrice);
    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice];
    const sort = Object.hasOwn(SORTS, str(query.sort)) ? str(query.sort) : "newest";

    // Dates are only meaningful as a valid pair (future, check-out after check-in, <= 30 nights).
    let checkIn = "";
    let checkOut = "";
    let stay = null;
    const s = validateStay({ checkIn: str(query.checkIn), checkOut: str(query.checkOut), now });
    if (!s.error) {
        checkIn = str(query.checkIn);
        checkOut = str(query.checkOut);
        stay = s;
    }
    const g = parseInt(str(query.guests), 10);
    const guests = Number.isInteger(g) && g >= 1 && g <= 20 ? g : "";
    const pageN = parseInt(str(query.page), 10);
    const page = Number.isInteger(pageN) && pageN > 1 ? pageN : "";

    const filter = {};
    if (q) {
        // every word must match somewhere (title, place, description) or be a category name
        const tokens = q.split(" ").slice(0, MAX_TOKENS);
        filter.$and = tokens.map((t) => {
            const rx = new RegExp(escapeRegex(t), "i");
            const clauses = [{ title: rx }, { location: rx }, { country: rx }, { description: rx }, { category: rx }];
            return { $or: clauses };
        });
    }
    if (category) filter.category = category;
    if (minPrice !== null || maxPrice !== null) {
        filter.price = {};
        if (minPrice !== null) filter.price.$gte = minPrice;
        if (maxPrice !== null) filter.price.$lte = maxPrice;
    }
    if (guests) filter.maxGuests = { $gte: guests };

    return {
        filter,
        sort: SORTS[sort],
        stay, // { checkIn: Date, checkOut: Date, nights } when dates are valid
        params: {
            q,
            category,
            minPrice: minPrice ?? "",
            maxPrice: maxPrice ?? "",
            checkIn,
            checkOut,
            guests,
            sort,
            page,
        },
    };
}

// Omitted form of a normalised value: empty strings and defaults are left out of URLs.
const isDefault = (key, value) => value === "" || value === null || value === undefined || (key === "sort" && value === "newest");

function toQueryString(params, overrides = {}) {
    const merged = { ...params, ...overrides };
    const sp = new URLSearchParams();
    for (const key of PARAM_KEYS) {
        if (!isDefault(key, merged[key])) sp.set(key, String(merged[key]));
    }
    return sp.toString();
}

function listingsUrl(params, overrides = {}) {
    const qs = toQueryString(params, overrides);
    return "/listings" + (qs ? `?${qs}` : "");
}

// True when the visitor's raw query differs from the normalised one in any known
// parameter (unknown params such as utm_source are ignored).
function needsRedirect(rawQuery = {}, params) {
    for (const key of PARAM_KEYS) {
        const raw = rawQuery[key];
        if (raw === undefined) continue;
        if (typeof raw !== "string") return true; // arrays / nested objects
        if (isDefault(key, params[key])) return true; // sent something that normalises to "nothing"
        if (raw !== String(params[key])) return true;
    }
    return false;
}

// "Stay" query string to carry dates/guests from the search to a listing page.
function stayQuery(params) {
    const sp = new URLSearchParams();
    if (params.checkIn && params.checkOut) {
        sp.set("checkIn", params.checkIn);
        sp.set("checkOut", params.checkOut);
    }
    if (params.guests) sp.set("guests", String(params.guests));
    const s = sp.toString();
    return s ? `?${s}` : "";
}

module.exports = {
    SORTS,
    SORT_LABELS,
    PARAM_KEYS,
    parseListingQuery,
    toQueryString,
    listingsUrl,
    needsRedirect,
    stayQuery,
    escapeRegex,
};
