process.env.TEST_RATE_LIMIT = "1";
const h = require("./helpers/harness")("api");
const test = require("node:test");
const assert = require("node:assert/strict");
const User = require("../src/modules/users/user.model");

test.before(h.start);
test.after(h.stop);

const json = (res) => JSON.parse(res.text);

test("health and unknown routes answer in JSON with one error shape", async (t) => {
    if (h.skip(t)) return;
    const c = h.client();
    assert.equal(json(await c.get("/api/v1/health")).status, "ok");
    const missing = await c.get("/api/v1/nope");
    assert.equal(missing.status, 404);
    assert.equal(json(missing).error.code, "not_found");
});

test("register, me, logout and login work with the token each response returns", async (t) => {
    if (h.skip(t)) return;
    const c = h.client();
    c.csrf = json(await c.get("/api/v1/csrf")).csrfToken;

    const created = await c.postJson("/api/v1/auth/register", { username: "apiuser", email: "api@example.com", password: h.PASSWORD });
    assert.equal(created.status, 201);
    assert.equal(json(created).user.username, "apiuser");
    assert.ok(!created.text.includes("hash") && !created.text.includes("salt"));
    assert.equal(json(await c.get("/api/v1/auth/me")).user.email, "api@example.com");

    c.csrf = json(created).csrfToken;
    const out = await c.postJson("/api/v1/auth/logout", {});
    assert.equal(json(out).user, null);

    c.csrf = json(out).csrfToken;
    const back = await c.postJson("/api/v1/auth/login", { username: "api@example.com", password: h.PASSWORD });
    assert.equal(back.status, 200);
    assert.equal(json(back).user.username, "apiuser");
});

test("API errors: missing CSRF, invalid input, wrong password, duplicate account", async (t) => {
    if (h.skip(t)) return;
    const c = h.client();
    const forged = await c.postJson("/api/v1/auth/login", { username: "a", password: "b" }, { csrf: false });
    assert.equal(forged.status, 403);
    assert.equal(json(forged).error.code, "forbidden");

    c.csrf = json(await c.get("/api/v1/csrf")).csrfToken;
    const invalid = await c.postJson("/api/v1/auth/register", { username: "x", email: "nope", password: "short" });
    assert.equal(invalid.status, 400);
    assert.deepEqual(json(invalid).error.details.map((d) => d.field).sort(), ["email", "password", "username"]);

    const wrong = await c.postJson("/api/v1/auth/login", { username: "apiuser", password: "wrong-password" });
    assert.equal(wrong.status, 401);
    const dupe = await c.postJson("/api/v1/auth/register", { username: "other", email: "api@example.com", password: h.PASSWORD });
    assert.equal(dupe.status, 409);
    assert.equal(await User.countDocuments({ email: "api@example.com" }), 1);
});

test("static files do not count towards the request limit", async (t) => {
    if (h.skip(t)) return;
    const c = h.client();
    assert.equal((await c.get("/css/main.css")).headers.get("ratelimit"), null);
    assert.ok((await c.get("/privacy")).headers.get("ratelimit"));
});
