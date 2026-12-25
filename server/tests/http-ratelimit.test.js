// Rate limiters are skipped in the other test files; this one turns them on.
process.env.TEST_RATE_LIMIT = "1";
const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers/harness")("ratelimit");

const flash = (html) => [...html.matchAll(/<span>([^<]*)<\/span>\s*<button type="button" class="toast-close"/g)].map((m) => m[1]);

let guest;
test.before(async () => {
    await h.start();
    if (!h.dbUp) return;
    await h.user({ username: "rl_guest" });
    guest = h.client();
    await guest.login("rl_guest"); // log in before the login limiter is exhausted by the first test
});
test.after(h.stop);

test("login attempts are rate limited per IP (20 / 15 min)", async (t) => {
    if (h.skip(t)) return;
    const c = h.client();
    let blocked = 0;
    for (let i = 0; i < 24; i++) {
        const r = await c.login(`nobody${i}`, "wrong-password");
        if (r.status === 302 && r.location === "/login") {
            const msg = flash((await c.get("/login")).text);
            if (msg.some((m) => /Too many attempts/.test(m))) blocked++;
        }
    }
    assert.ok(blocked >= 3, `expected the limiter to kick in after 20 attempts (blocked ${blocked})`);
});

test("signup, password-reset and booking endpoints are limited too", async (t) => {
    if (h.skip(t)) return;
    const c = h.client();
    let signupBlocked = false;
    for (let i = 0; i < 12; i++) {
        const r = await c.post("/signup", { username: `limited${i}`, email: `limited${i}@example.com`, password: "longenough1" });
        if (r.location === "/signup") signupBlocked = true;
        await c.post("/logout", {});
    }
    assert.ok(signupBlocked, "11th+ signup from one IP must be refused");

    let resetBlocked = false;
    for (let i = 0; i < 7; i++) {
        const r = await c.post("/forgot", { email: `x${i}@example.com` });
        if (r.location === "/forgot") resetBlocked = true;
    }
    assert.ok(resetBlocked, "password-reset requests are limited to 5 / hour");

    const host = await h.user();
    const listing = await h.listing(host);
    const g = guest;
    let bookingBlocked = false;
    for (let i = 0; i < 23; i++) {
        await g.post(`/listings/${listing._id}/bookings`, { "booking[checkIn]": "2020-01-01", "booking[checkOut]": "2020-01-02", "booking[guests]": "1" });
        const msgs = flash((await g.get("/privacy")).text);
        if (msgs.some((m) => /Too many booking attempts/.test(m))) bookingBlocked = true;
    }
    assert.ok(bookingBlocked, "booking attempts are limited to 20 / hour");
});
