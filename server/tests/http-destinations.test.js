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
    assert.equal(json(await c.get("/api/v1/destinations")).destinations.length, DATA.length);
});

test("search, tag filter and sorting; bad input is rejected", async (t) => {
    if (h.skip(t)) return;
    const names = async (qs) => json(await c.get(`/api/v1/destinations${qs}`)).destinations.map((d) => d.name);
    assert.deepEqual(await names("?q=japan"), ["Kyoto"]);
    assert.ok((await names("?tag=beach")).includes("Goa"));
    assert.equal((await names("?sort=cost_asc"))[0], "Manali");
    assert.equal((await names("?limit=3")).length, 3);
    assert.deepEqual(await names("?q=.*"), []);
    assert.equal((await c.get("/api/v1/destinations?sort=drop")).status, 400);
});

test("ratings come from stays in the same country; unknown slug is 404", async (t) => {
    if (h.skip(t)) return;
    const { destination, stays } = json(await c.get("/api/v1/destinations/kyoto"));
    assert.equal(destination.rating, 4.5);
    assert.equal(destination.reviewCount, 4);
    assert.equal(stays.length, 2);
    assert.ok(destination.attractions.length >= 4);
    assert.equal(json(await c.get("/api/v1/destinations/iceland")).destination.rating, null);
    assert.equal((await c.get("/api/v1/destinations/atlantis")).status, 404);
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
