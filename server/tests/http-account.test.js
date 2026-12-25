// Accounts, sessions, preferences and roles: what each kind of visitor may and may not do.
const h = require("./helpers/harness")("account");
const test = require("node:test");
const assert = require("node:assert/strict");
const { seedDestinations } = require("../seeds/destinations");
const { outbox } = require("../src/services/mailer");

const json = (res) => JSON.parse(res.text);
const NEW = "An0ther#Secret";
const afterDelay = () => new Promise((r) => setTimeout(r, 2500)); // the built-in pause after a wrong password

async function api(username, password = h.PASSWORD, extra = {}) {
    const c = h.client();
    c.csrf = json(await c.get("/api/v1/csrf")).csrfToken;
    if (username) {
        const res = await c.postJson("/api/v1/auth/login", { username, password, ...extra });
        c.status = res.status;
        c.setCookie = res.headers.getSetCookie();
        if (res.status === 200) c.csrf = json(res).csrfToken;
    }
    c.call = async (method, path, data) => {
        const res = await c.request(`/api/v1${path}`, {
            method,
            headers: { "content-type": "application/json", accept: "application/json", "x-csrf-token": c.csrf },
            body: data ? JSON.stringify(data) : undefined,
        });
        const body = json(res);
        if (body.csrfToken) c.csrf = body.csrfToken;
        return { status: res.status, body };
    };
    return c;
}
const me = async (c) => (await c.call("GET", "/auth/me")).body.user;
const lastLink = () => /https?:\/\/\S+\/(reset|verify)\/([a-f0-9]+)/.exec(outbox.at(-1).text)[2];

test.before(async () => {
    await h.start();
    if (h.dbUp) await seedDestinations();
});
test.after(h.stop);

test("forgot, reset and verify by API; a reset ends old sessions", async (t) => {
    if (h.skip(t)) return;
    await h.user({ username: "rita", email: "rita@example.com" });
    const old = await api("rita");
    const anon = await api();

    const before = outbox.length;
    assert.equal((await anon.call("POST", "/auth/forgot", { email: "nobody@example.com" })).status, 200);
    assert.equal(outbox.length, before); // same answer, no mail
    await anon.call("POST", "/auth/forgot", { email: "rita@example.com" });
    const token = lastLink();
    assert.equal((await anon.call("POST", `/auth/reset/${token}`, { password: "short" })).status, 400);
    assert.equal((await anon.call("POST", `/auth/reset/${token}`, { password: NEW })).status, 200);
    assert.equal((await anon.call("POST", `/auth/reset/${token}`, { password: NEW })).status, 400); // single use
    assert.equal(await me(old), null);
    assert.equal((await api("rita")).status, 401);
    await afterDelay();
    assert.equal((await api("rita", NEW)).status, 200);

    const vera = await api();
    await vera.call("POST", "/auth/register", { username: "vera", email: "vera@example.com", password: h.PASSWORD });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal((await vera.call("POST", `/auth/verify/${lastLink()}`)).status, 200);
    assert.equal((await me(vera)).emailVerified, true);
});

test("profile and preferences are saved; protected fields are ignored", async (t) => {
    if (h.skip(t)) return;
    await h.user({ username: "pia" });
    const c = await api("pia");
    const { status, body } = await c.call("PATCH", "/account/profile", {
        displayName: "Pia", homeCity: "Pune", role: "admin", emailVerified: true,
        preferences: { travelStyle: "solo", interests: ["beach", "food"], dailyBudget: 5000, preferredDestinations: ["goa", "nowhere"] },
    });
    assert.equal(status, 200);
    assert.deepEqual(body.profile.preferences.preferredDestinations, ["goa"]);
    assert.equal(body.profile.homeCity, "Pune");
    assert.equal(body.user.role, "user");
    assert.equal(body.user.emailVerified, false);
    const cleared = await c.call("PATCH", "/account/profile", { homeCity: "" });
    assert.equal(cleared.body.profile.homeCity, "");
    assert.equal(cleared.body.profile.displayName, "Pia");
    assert.equal((await c.call("PATCH", "/account/profile", { preferences: { interests: ["gambling"] } })).status, 400);
    assert.equal((await (await api()).call("GET", "/account/profile")).status, 401);
});

test("the dashboard suggests places that fit the preferences", async (t) => {
    if (h.skip(t)) return;
    await h.user({ username: "rec" });
    const c = await api("rec");
    assert.deepEqual((await c.call("GET", "/me/dashboard")).body.recommended, []);
    await c.call("PATCH", "/account/profile", { preferences: { interests: ["beach"], dailyBudget: 5000, preferredDestinations: ["paris"] } });
    const slugs = (await c.call("GET", "/me/dashboard")).body.recommended.map((d) => d.slug);
    assert.equal(slugs[0], "paris");
    assert.ok(slugs.includes("goa") && !slugs.includes("santorini"), slugs.join());
});

test("password and email changes need the password and sign other devices out", async (t) => {
    if (h.skip(t)) return;
    await h.user({ username: "omar", email: "omar@example.com" });
    const here = await api("omar");
    const there = await api("omar");

    assert.equal((await here.call("POST", "/account/password", { currentPassword: "wrong-guess", newPassword: NEW })).status, 400);
    await afterDelay();
    assert.equal((await here.call("POST", "/account/password", { currentPassword: h.PASSWORD, newPassword: NEW })).status, 200);
    assert.equal((await me(here)).username, "omar");
    assert.equal(await me(there), null);

    await h.user({ username: "taken", email: "taken@example.com" });
    assert.equal((await here.call("POST", "/account/email", { email: "taken@example.com", password: NEW })).status, 409);
    const changed = await here.call("POST", "/account/email", { email: "omar2@example.com", password: NEW });
    assert.equal(changed.body.user.emailVerified, false);

    const third = await api("omar", NEW);
    assert.equal((await here.call("POST", "/account/sessions/revoke")).status, 200);
    assert.equal(await me(third), null);
    assert.ok(await me(here));
});

test("'keep me signed in' controls whether the cookie outlives the browser", async (t) => {
    if (h.skip(t)) return;
    await h.user({ username: "kim" });
    assert.match((await api("kim")).setCookie.join(), /Expires=/);
    assert.doesNotMatch((await api("kim", h.PASSWORD, { remember: false })).setCookie.join(), /Expires=/);
});

test("deleting an account is refused while others depend on it, then cleans up", async (t) => {
    if (h.skip(t)) return;
    const { User, Review, Listing } = h.models();
    const host = await h.user({ username: "hostess" });
    const guest = await h.user({ username: "gus" });
    const stay = await h.listing(host);
    await h.completedStay(stay, guest);
    await Review.create({ listing: stay._id, author: guest._id, rating: 5, comment: "Lovely place to stay." });
    await Review.refreshListingStats(stay._id);

    const asHost = await api("hostess");
    assert.equal((await asHost.call("POST", "/account/delete", { password: h.PASSWORD })).status, 409);
    const c = await api("gus");
    assert.equal((await c.call("POST", "/account/delete", { password: "wrong-guess" })).status, 400);
    await afterDelay();
    assert.equal((await c.call("POST", "/account/delete", { password: h.PASSWORD })).status, 200);
    assert.equal(await User.exists({ _id: guest._id }), null);
    assert.equal((await Listing.findById(stay._id)).reviewCount, 0);
    assert.equal(await me(c), null);
});

test("admin routes refuse guests and users; admins manage users and content", async (t) => {
    if (h.skip(t)) return;
    const boss = await h.user({ username: "boss", role: "admin" });
    const target = await h.user({ username: "tariq" });
    const anon = await api();
    const plain = await api("tariq");
    const admin = await api("boss");
    const paths = [["GET", "/admin/stats"], ["GET", "/admin/users"], ["PATCH", `/admin/users/${boss._id}`], ["DELETE", `/admin/users/${boss._id}`],
        ["POST", "/admin/destinations"], ["DELETE", "/admin/destinations/goa"], ["DELETE", `/admin/stays/${boss._id}`], ["DELETE", `/admin/reviews/${boss._id}`]];
    for (const [method, path] of paths) {
        assert.equal((await anon.call(method, path, method === "GET" ? undefined : {})).status, 401, `${method} ${path}`);
        assert.equal((await plain.call(method, path, method === "GET" ? undefined : {})).status, 403, `${method} ${path}`);
    }

    assert.equal((await admin.call("PATCH", `/admin/users/${boss._id}`, { role: "user" })).status, 409); // not yourself
    assert.equal((await admin.call("PATCH", `/admin/users/${target._id}`, { suspended: true })).body.user.suspended, true);
    assert.equal(await me(plain), null);
    assert.equal((await api("tariq")).status, 401);
    await admin.call("PATCH", `/admin/users/${target._id}`, { suspended: false });
    assert.equal((await api("tariq")).status, 200);

    const place = { name: "Test Town", country: "India", description: "A place made for a test.", images: ["https://images.unsplash.com/photo-1?w=800"],
        avgDailyCost: 100, lat: 10, lng: 20, attractions: [{ name: "Old well", lat: 10, lng: 20 }] };
    assert.equal((await admin.call("POST", "/admin/destinations", { ...place, images: ["https://evil.example/x.jpg"] })).status, 400);
    assert.equal((await admin.call("POST", "/admin/destinations", place)).status, 201);
    assert.equal((await admin.call("PUT", "/admin/destinations/test-town", { ...place, name: "Renamed" })).body.destination.slug, "test-town");
    await seedDestinations(); // must not undo admin edits
    assert.equal((await admin.call("DELETE", "/admin/destinations/test-town")).status, 200);

    const stay = await h.listing(boss);
    await h.models().Booking.create({ listing: stay._id, guest: target._id, checkIn: new Date(h.dayStr(5)), checkOut: new Date(h.dayStr(7)),
        nights: 2, guests: 1, pricePerNight: 1, totalPrice: 2 });
    assert.equal((await admin.call("DELETE", `/admin/stays/${stay._id}`)).status, 409);
});
