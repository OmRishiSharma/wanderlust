const h = require("./helpers/harness")("destinations");
const test = require("node:test");
const assert = require("node:assert/strict");
const { seedDestinations, DATA } = require("../seeds/destinations");

const json = (res) => JSON.parse(res.text);
let c;

test.before(async () => {
    await h.start();
    if (h.skip({ skip() {} })) return;
    await seedDestinations();
    const host = await h.user({ username: "desthost" });
    await h.listing(host, { country: "Japan", avgRating: 4, reviewCount: 2 });
    await h.listing(host, { country: "Japan", avgRating: 5, reviewCount: 2 });
    c = h.client();
});
test.after(h.stop);

test("seeding twice does not duplicate destinations", async (t) => {
    if (h.skip(t)) return;
    await seedDestinations();
    assert.equal(json(await c.get("/api/v1/destinations?limit=200")).total, DATA.length);
});

test("search, tag filter and sorting; bad input is rejected", async (t) => {
    if (h.skip(t)) return;
    const names = async (qs) => json(await c.get(`/api/v1/destinations${qs}`)).destinations.map((d) => d.name);
    assert.deepEqual(await names("?q=japan"), ["Kyoto", "Tokyo"]);
    assert.ok((await names("?tag=beach")).includes("Goa"));
    assert.equal((await names("?sort=cost_asc"))[0], "Hampi");
    assert.equal((await names("?limit=3")).length, 3);
    assert.deepEqual(await names("?q=.*"), []);
    assert.equal((await c.get("/api/v1/destinations?sort=drop")).status, 400);
});

test("filters by budget, country and season, and pages through results", async (t) => {
    if (h.skip(t)) return;
    const get = async (qs) => json(await c.get(`/api/v1/destinations${qs}`));
    const cheap = await get("?maxCost=5000&limit=200");
    assert.ok(cheap.total > 0 && cheap.destinations.every((d) => d.avgDailyCost <= 5000));
    assert.ok((await get("?country=India&limit=200")).destinations.every((d) => d.country === "India"));
    assert.ok((await get("?season=jun-aug&limit=200")).destinations.every((d) => d.bestMonths.some((m) => m >= 6 && m <= 8)));
    assert.equal((await get("?q=colosseum")).destinations[0].name, "Rome"); // attraction names are searchable

    const first = await get("?limit=5&sort=name");
    const last = await get("?limit=5&sort=name&page=99");
    assert.equal(first.pages, Math.ceil(DATA.length / 5));
    assert.equal(last.page, first.pages);
    assert.ok(!first.destinations.some((d) => last.destinations.some((x) => x.slug === d.slug)));
    for (const bad of ["?season=monsoon", "?minRating=9", "?page=0", "?maxCost=abc"]) assert.equal((await c.get(`/api/v1/destinations${bad}`)).status, 400, bad);
});

test("autocomplete suggests places and countries", async (t) => {
    if (h.skip(t)) return;
    const get = async (q) => json(await c.get(`/api/v1/destinations/suggest?q=${encodeURIComponent(q)}`)).suggestions.map((s) => s.label);
    assert.deepEqual(await get("ky"), ["Kyoto"]);
    assert.ok((await get("ja")).includes("Japan"));
    assert.deepEqual(await get("k"), []);
    assert.deepEqual(await get("(("), []);
});

test("details include tips, expenses and nearby places with distances", async (t) => {
    if (h.skip(t)) return;
    const { destination: d, stays, reviews } = json(await c.get("/api/v1/destinations/kyoto"));
    assert.equal(d.city, "Kyoto");
    assert.equal(Object.values(d.expenses).reduce((a, b) => a + b, 0), d.avgDailyCost);
    assert.ok(d.travelTips.length >= 3);
    assert.ok(d.nearby.every((n) => n.distanceKm > 0 && n.distanceKm < 200));
    assert.equal(stays.length, 2);
    assert.deepEqual(reviews, []);
    assert.equal(d.rating, null);
    assert.equal((await c.get("/api/v1/destinations/atlantis")).status, 404);
});

test("every seeded destination's expense split adds up to its daily estimate", () => {
    const DETAILS = require("../seeds/destinationDetails");
    for (const row of DATA) {
        const slug = row[0].toLowerCase().replace(/ /g, "-");
        assert.equal(DETAILS[slug].expenses.reduce((a, b) => a + b, 0), row[7], slug);
    }
});

test("reviews: one each, only the author or an admin can remove them, ratings follow", async (t) => {
    if (h.skip(t)) return;
    const { DestinationReview } = { DestinationReview: require("../src/modules/destinations/destinationReview.model") };
    await DestinationReview.init();
    const signIn = async (name, extra) => {
        await h.user({ username: name, ...extra });
        const u = h.client();
        u.csrf = json(await u.get("/api/v1/csrf")).csrfToken;
        u.csrf = json(await u.postJson("/api/v1/auth/login", { username: name, password: h.PASSWORD })).csrfToken;
        u.remove = (id) => u.request(`/api/v1/destinations/goa/reviews/${id}`, { method: "DELETE", headers: { "x-csrf-token": u.csrf } });
        return u;
    };
    const post = (u, data) => u.postJson("/api/v1/destinations/goa/reviews", data);
    const anon = h.client();
    anon.csrf = json(await anon.get("/api/v1/csrf")).csrfToken;
    assert.equal((await post(anon, { rating: 5, comment: "Nice" })).status, 401);

    const ann = await signIn("ann");
    const bob = await signIn("bob");
    assert.equal((await post(ann, { rating: 6, comment: "Too good" })).status, 400);
    assert.equal((await post(ann, { rating: 5, comment: "Lovely beaches." })).status, 201);
    assert.equal((await post(ann, { rating: 1, comment: "Again" })).status, 409);
    await post(bob, { rating: 2, comment: "Too hot for me." });

    let page = json(await bob.get("/api/v1/destinations/goa"));
    assert.equal(page.destination.rating, 3.5);
    assert.equal(page.reviewed, true);
    const theirs = page.reviews.find((r) => !r.canDelete);
    assert.equal((await bob.remove(theirs.id)).status, 404);
    assert.equal((await bob.remove("nonsense")).status, 404);
    assert.deepEqual(json(await c.get("/api/v1/destinations?minRating=3&limit=200")).destinations.map((d) => d.slug), ["goa"]);
    assert.equal(json(await c.get("/api/v1/destinations?sort=rating")).destinations[0].slug, "goa");

    const boss = await signIn("reviewboss", { role: "admin" });
    assert.equal((await boss.remove(theirs.id)).status, 200);
    page = json(await c.get("/api/v1/destinations/goa"));
    assert.equal(page.destination.reviewCount, 1);
});

test("saving and the dashboard require a session", async (t) => {
    if (h.skip(t)) return;
    const anon = h.client();
    assert.equal((await anon.get("/api/v1/me/dashboard")).status, 401);
    anon.csrf = json(await anon.get("/api/v1/csrf")).csrfToken;
    assert.equal((await anon.postJson("/api/v1/destinations/kyoto/save", {})).status, 401);

    await h.user({ username: "saver" });
    const u = h.client();
    u.csrf = json(await u.get("/api/v1/csrf")).csrfToken;
    u.csrf = json(await u.postJson("/api/v1/auth/login", { username: "saver", password: h.PASSWORD })).csrfToken;
    assert.equal(json(await u.postJson("/api/v1/destinations/kyoto/save", {})).saved, true);
    const dash = json(await u.get("/api/v1/me/dashboard"));
    assert.deepEqual(dash.savedDestinations.map((d) => d.slug), ["kyoto"]);
    assert.equal(dash.spending.months.length, 6);
    assert.equal(json(await u.postJson("/api/v1/destinations/kyoto/save", {})).saved, false);
});
