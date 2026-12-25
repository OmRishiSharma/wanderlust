const test = require("node:test");
const assert = require("node:assert/strict");
const { parseListingQuery, escapeRegex, needsRedirect, listingsUrl, toQueryString, stayQuery } = require("../src/modules/listings/search");
const { paginate, pageWindow } = require("../src/utils/pagination");
const { distance, closest, didYouMean } = require("../src/modules/listings/suggest");

const NOW = new Date("2030-01-10T12:00:00Z");
const parse = (q) => parseListingQuery(q, { now: NOW });

test("parseListingQuery: empty query gives defaults", () => {
    const { filter, sort, params } = parse({});
    assert.deepEqual(filter, {});
    assert.deepEqual(sort, { createdAt: -1, _id: -1 });
    assert.equal(params.sort, "newest");
    assert.equal(params.page, "");
});

test("parseListingQuery: every search word must match (regex-safe)", () => {
    const { filter } = parse({ q: "beach a.b(c" });
    assert.equal(filter.$and.length, 2); // "beach" and "a.b(c"
    const titleRx = filter.$and[1].$or[0].title;
    assert.ok(titleRx.test("xa.b(cx"));
    assert.ok(!titleRx.test("aXb(c")); // '.' must not act as a wildcard
    assert.equal(escapeRegex("a+b"), "a\\+b");
});

test("parseListingQuery: category (case-insensitive), price range and sort", () => {
    const { filter, sort, params } = parse({ category: "beach", minPrice: "500", maxPrice: "2000", sort: "price_desc" });
    assert.equal(filter.category, "Beach");
    assert.deepEqual(filter.price, { $gte: 500, $lte: 2000 });
    assert.equal(sort.price, -1);
    assert.equal(params.category, "Beach");
});

test("minPrice > maxPrice is swapped instead of returning nothing", () => {
    const { filter, params } = parse({ minPrice: "900", maxPrice: "100" });
    assert.deepEqual(filter.price, { $gte: 100, $lte: 900 });
    assert.equal(params.minPrice, 100);
    assert.equal(params.maxPrice, 900);
});

test("negative, non-numeric and absurd prices are dropped", () => {
    const { filter } = parse({ minPrice: "-5", maxPrice: "abc" });
    assert.deepEqual(filter, {});
    assert.deepEqual(parse({ maxPrice: "99999999999" }).filter, {});
});

test("unknown category/sort and hostile input are ignored", () => {
    const { filter, sort, params } = parse({ q: { $ne: "x" }, category: "NotACategory", sort: "__proto__", page: ["2"], guests: "-1" });
    assert.deepEqual(filter, {});
    assert.deepEqual(sort, { createdAt: -1, _id: -1 });
    assert.equal(params.sort, "newest");
    assert.equal(params.page, "");
    assert.equal(params.guests, "");
});

test("dates are only kept as a valid future pair", () => {
    assert.equal(parse({ checkIn: "2030-02-01", checkOut: "2030-02-04" }).params.checkIn, "2030-02-01");
    assert.ok(parse({ checkIn: "2030-02-01", checkOut: "2030-02-04" }).stay);
    for (const bad of [
        { checkIn: "2030-02-01" }, // lonely date
        { checkIn: "2029-12-01", checkOut: "2029-12-05" }, // past
        { checkIn: "2030-02-05", checkOut: "2030-02-01" }, // reversed
        { checkIn: "nope", checkOut: "2030-02-01" },
    ]) {
        const { params, stay } = parse(bad);
        assert.equal(params.checkIn, "", JSON.stringify(bad));
        assert.equal(stay, null);
    }
});

test("guests filter becomes a maxGuests constraint", () => {
    assert.deepEqual(parse({ guests: "4" }).filter.maxGuests, { $gte: 4 });
    assert.equal(parse({ guests: "99" }).params.guests, "");
});

test("needsRedirect: only when a known parameter differs from its normalised form", () => {
    const n = (q) => needsRedirect(q, parse(q).params);
    assert.equal(n({}), false);
    assert.equal(n({ category: "Beach" }), false);
    assert.equal(n({ page: "2" }), false);
    assert.equal(n({ utm_source: "x" }), false); // unknown params are left alone
    assert.equal(n({ sort: "newest" }), true); // default value should be omitted
    assert.equal(n({ page: "1" }), true);
    assert.equal(n({ page: "abc" }), true);
    assert.equal(n({ page: "-3" }), true);
    assert.equal(n({ category: "beach" }), true); // normalised to "Beach"
    assert.equal(n({ category: "Nope" }), true);
    assert.equal(n({ sort: "bogus" }), true);
    assert.equal(n({ minPrice: "9", maxPrice: "1" }), true);
    assert.equal(n({ minPrice: "-1" }), true);
    assert.equal(n({ q: ["a", "b"] }), true);
    assert.equal(n({ q: "  spaced   out " }), true);
});

test("listingsUrl builds stable, minimal canonical URLs", () => {
    const { params } = parse({ q: "goa", category: "Beach", sort: "rating", page: "3" });
    assert.equal(listingsUrl(params), "/listings?q=goa&category=Beach&sort=rating&page=3");
    assert.equal(listingsUrl(params, { page: "" }), "/listings?q=goa&category=Beach&sort=rating");
    assert.equal(listingsUrl(parse({}).params), "/listings");
    assert.equal(toQueryString(parse({ sort: "newest" }).params), "");
});

test("stayQuery carries dates + guests to a listing page", () => {
    const { params } = parse({ checkIn: "2030-02-01", checkOut: "2030-02-04", guests: "2" });
    assert.equal(stayQuery(params), "?checkIn=2030-02-01&checkOut=2030-02-04&guests=2");
    assert.equal(stayQuery(parse({}).params), "");
});

test("paginate clamps pages and computes offsets", () => {
    assert.deepEqual(paginate({ page: "2", limit: 12, total: 30 }), {
        page: 2, pages: 3, limit: 12, total: 30, skip: 12, hasPrev: true, hasNext: true,
    });
    assert.equal(paginate({ page: "99", limit: 12, total: 30 }).page, 3);
    assert.equal(paginate({ page: "-4", limit: 12, total: 30 }).page, 1);
    assert.equal(paginate({ page: "abc", limit: 12, total: 0 }).pages, 1);
});

test("pageWindow adds ellipses for long ranges", () => {
    assert.deepEqual(pageWindow(1, 3), [1, 2, 3]);
    assert.deepEqual(pageWindow(6, 12), [1, "…", 5, 6, 7, "…", 12]);
});

test("suggest: edit distance (a swap counts as one edit)", () => {
    assert.equal(distance("goa", "goa"), 0);
    assert.equal(distance("goa", "gao"), 1);
    assert.equal(distance("bali", "baly"), 1);
    assert.equal(distance("", "abc"), 3);
});

test("suggest: closest and didYouMean", () => {
    const vocab = ["Goa", "Bali", "Tuscany", "Tokyo", "Maldives", "Beach", "Cabin"];
    assert.deepEqual(closest("goaa", vocab), ["Goa"]);
    assert.deepEqual(closest("tusc", vocab), ["Tuscany"]); // prefix
    assert.deepEqual(closest("xx", vocab), []); // too short
    assert.deepEqual(closest("zzzzzz", vocab), []);
    assert.equal(didYouMean("maldivs beech", vocab), "Maldives Beach");
    assert.equal(didYouMean("goa", vocab), null); // already correct
    assert.equal(didYouMean("qqqqqq", vocab), null);
});
