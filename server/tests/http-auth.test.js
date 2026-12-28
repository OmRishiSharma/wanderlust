// Firebase is mocked below, so give the app a (fake) key before anything loads config.
process.env.FIREBASE_API_KEY = "test-key";
process.env.FIREBASE_PROJECT_ID = "demo-project";
const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers/harness")("auth");
const { outbox } = require("../src/services/mailer");
const { hash } = require("../src/modules/auth/tokens");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const flash = (html) => [...html.matchAll(/<span>([^<]*)<\/span>\s*<button type="button" class="toast-close"/g)].map((m) => m[1].replace(/&#39;/g, "'").replace(/&amp;/g, "&"));

test.before(h.start);
test.after(h.stop);

test("signup: validation, duplicates (email + case-insensitive username), auto login", async (t) => {
    if (h.skip(t)) return;
    const a = h.client();
    const ok = await a.post("/signup", { username: "Maya", email: "Maya@Example.com", password: "longenough1" });
    assert.equal(ok.status, 302);
    assert.equal(ok.location, "/listings");
    const home = await a.get("/listings");
    assert.match(home.text, /Signed in as/);
    assert.ok(flash(home.text).some((m) => /Welcome to Wanderlust, Maya/.test(m)));

    const b = h.client();
    // same username, different case
    let r = await b.post("/signup", { username: "maya", email: "other@example.com", password: "longenough1" });
    assert.equal(r.location, "/signup");
    assert.ok(flash((await b.get("/signup")).text).some((m) => /username is already taken/.test(m)));
    // same email, different case
    await b.post("/signup", { username: "someone", email: "MAYA@example.com", password: "longenough1" });
    assert.ok(flash((await b.get("/signup")).text).some((m) => /email already exists/.test(m)));
    // validation
    for (const bad of [{ username: "x", email: "a@b.co", password: "longenough1" }, { username: "ok_name", email: "nope", password: "longenough1" }, { username: "ok_name", email: "a@b.co", password: "short" }, { username: "bad name!", email: "a@b.co", password: "longenough1" }]) {
        assert.equal((await b.post("/signup", bad)).status, 400, JSON.stringify(bad));
    }
    // verification email was queued with a link, token not stored in clear
    const mail = outbox.find((m) => m.to === "maya@example.com" && /Verify/.test(m.subject));
    assert.ok(mail, "verification email sent");
    const token = mail.text.match(/\/verify\/([a-f0-9]{64})/)[1];
    const { User } = h.models();
    const stored = await User.findOne({ username: "Maya" }).select("+verifyTokenHash");
    assert.equal(stored.emailVerified, false);
    assert.equal(stored.verifyTokenHash, hash(token));
    assert.notEqual(stored.verifyTokenHash, token);
    const v = await a.get(`/verify/${token}`);
    assert.equal(v.status, 302);
    assert.equal((await User.findOne({ username: "Maya" })).emailVerified, true);
    assert.equal((await a.get(`/verify/${token}`)).location, "/profile"); // single use: now just an error flash
});

test("login works with username OR email, any letter case; errors are generic", async (t) => {
    if (h.skip(t)) return;
    const u = await h.user({ username: "Traveller", email: "trav@example.com" });
    for (const id of ["Traveller", "traveller", "TRAVELLER", "trav@example.com", "TRAV@Example.COM"]) {
        const client = h.client();
        const r = await client.login(id);
        assert.equal(r.status, 302, id);
        assert.equal(r.location, "/listings", id);
        assert.match((await client.get("/listings")).text, /Signed in as/, id);
    }
    const bad = h.client();
    await bad.login("Traveller", "wrong-password");
    const m1 = flash((await bad.get("/login")).text);
    await bad.login("nobody-here", "wrong-password");
    const m2 = flash((await bad.get("/login")).text);
    assert.ok(m1.some((m) => m === "Incorrect username or password."));
    assert.ok(m2.some((m) => m === "Incorrect username or password."), "unknown users get the same message");
    assert.ok(u);
});

test("login redirects back to ?next, and refuses open redirects", async (t) => {
    if (h.skip(t)) return;
    await h.user({ username: "nexty" });
    // protected page -> /login?next=...
    const anon = h.client();
    const gate = await anon.get("/favourites");
    assert.equal(gate.status, 302);
    assert.equal(gate.location, "/login?next=%2Ffavourites");
    assert.match(gate.headers.get("x-robots-tag") || "", /noindex/);
    const form = await anon.get(gate.location);
    assert.match(form.text, /<input type="hidden" name="next" value="\/favourites">/);
    const done = await anon.post("/login", { username: "nexty", password: h.PASSWORD, next: "/favourites" });
    assert.equal(done.location, "/favourites");

    for (const evil of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", "evil.com/x"]) {
        const cl = h.client();
        const r = await cl.post("/login", { username: "nexty", password: h.PASSWORD, next: evil });
        assert.equal(r.location, "/listings", `next=${evil}`);
    }
    // evil ?next on the login page itself is not reflected into the form
    const page = await h.client().get("/login?next=//evil.com");
    assert.ok(!page.text.includes("evil.com"));
});

test("session id is regenerated on login (no session fixation)", async (t) => {
    if (h.skip(t)) return;
    await h.user({ username: "fixation" });
    const cl = h.client();
    await cl.get("/login");
    const before = cl.jar["wanderlust.sid"];
    assert.ok(before);
    const r = await cl.post("/login", { username: "fixation", password: h.PASSWORD });
    assert.equal(r.status, 302);
    assert.notEqual(cl.jar["wanderlust.sid"], before, "session cookie must change after authentication");
    // the old (pre-login) session id no longer authenticates anything
    const attacker = h.client();
    attacker.jar["wanderlust.sid"] = before;
    assert.equal((await attacker.get("/favourites")).status, 302);
});

test("account locks after repeated failures, even for the right password", async (t) => {
    if (h.skip(t)) return;
    await h.user({ username: "lockme" });
    const cl = h.client();
    for (let i = 0; i < 8; i++) await cl.login("lockme", "wrong-password-" + i);
    const r = await cl.login("lockme", h.PASSWORD);
    assert.equal(r.location, "/login");
    const msgs = flash((await cl.get("/login")).text);
    assert.ok(msgs.some((m) => /temporarily locked/.test(m)), msgs.join(" | "));
    assert.ok(!/Signed in as/.test((await cl.get("/listings")).text));
});

test("logout needs a CSRF token and ends the session", async (t) => {
    if (h.skip(t)) return;
    await h.user({ username: "leaver" });
    const cl = h.client();
    await cl.login("leaver");
    assert.equal((await cl.post("/logout", {}, { csrf: false })).status, 403);
    assert.match((await cl.get("/listings")).text, /Signed in as/); // still logged in
    const r = await cl.post("/logout", {});
    assert.equal(r.location, "/listings");
    assert.equal((await cl.get("/favourites")).status, 302);
});

test("password reset: emailed single-use hashed token that expires", async (t) => {
    if (h.skip(t)) return;
    const { User } = h.models();
    await h.user({ username: "forgetful", email: "forgetful@example.com" });
    const cl = h.client();
    outbox.length = 0;

    // unknown address: same response, no email
    let r = await cl.post("/forgot", { email: "ghost@example.com" });
    assert.equal(r.location, "/login");
    const sameMsg = flash((await cl.get("/login")).text).find((m) => /reset link is on its way/.test(m));
    assert.ok(sameMsg);
    assert.equal(outbox.length, 0);

    // known address
    await cl.post("/forgot", { email: "Forgetful@Example.com" });
    assert.ok(flash((await cl.get("/login")).text).some((m) => m === sameMsg), "identical message for known and unknown emails");
    assert.equal(outbox.length, 1);
    const token = outbox[0].text.match(/\/reset\/([a-f0-9]{64})/)[1];
    const row = await User.findOne({ username: "forgetful" }).select("+resetTokenHash +resetExpires");
    assert.equal(row.resetTokenHash, hash(token));
    assert.notEqual(row.resetTokenHash, token, "raw token is never stored");
    assert.ok(row.resetExpires > new Date() && row.resetExpires < new Date(Date.now() + 61 * 60 * 1000));

    assert.equal((await cl.get(`/reset/${token}`)).status, 200);
    assert.equal((await cl.get(`/reset/${"0".repeat(64)}`)).location, "/forgot"); // wrong token
    assert.equal((await cl.post(`/reset/${token}`, { password: "short" })).status, 400);

    r = await cl.post(`/reset/${token}`, { password: "BrandNewPassw0rd!" });
    assert.equal(r.location, "/login");
    assert.equal((await h.client().login("forgetful", h.PASSWORD)).location, "/login"); // old password dead
    await sleep(150); // built-in exponential back-off: a retry within ~25ms of a failure is refused
    assert.equal((await h.client().login("forgetful", "BrandNewPassw0rd!")).location, "/listings");

    // single use
    assert.equal((await cl.get(`/reset/${token}`)).location, "/forgot");
    assert.equal((await cl.post(`/reset/${token}`, { password: "AnotherPassw0rd!" })).location, "/forgot");
    await sleep(250);
    assert.equal((await h.client().login("forgetful", "AnotherPassw0rd!")).location, "/login");

    // expiry
    outbox.length = 0;
    await cl.post("/forgot", { email: "forgetful@example.com" });
    const t2 = outbox[0].text.match(/\/reset\/([a-f0-9]{64})/)[1];
    await User.updateOne({ username: "forgetful" }, { resetExpires: new Date(Date.now() - 1000) });
    assert.equal((await cl.get(`/reset/${t2}`)).location, "/forgot");
    assert.equal((await cl.post(`/reset/${t2}`, { password: "ExpiredPassw0rd!" })).location, "/forgot");
});

test("password reset clears a lockout", async (t) => {
    if (h.skip(t)) return;
    await h.user({ username: "lockedout", email: "lockedout@example.com" });
    const cl = h.client();
    for (let i = 0; i < 9; i++) await cl.login("lockedout", "nope" + i);
    outbox.length = 0;
    await cl.post("/forgot", { email: "lockedout@example.com" });
    const token = outbox[0].text.match(/\/reset\/([a-f0-9]{64})/)[1];
    await cl.post(`/reset/${token}`, { password: "FreshPassw0rd!!" });
    assert.equal((await h.client().login("lockedout", "FreshPassw0rd!!")).location, "/listings");
});

// ---- Google sign-in through Firebase (network mocked) -------------------------------------------------
function mockFirebase(users) {
    const real = global.fetch;
    global.fetch = async (url, opts) => {
        if (String(url).startsWith("https://identitytoolkit.googleapis.com/")) {
            const { idToken } = JSON.parse(opts.body);
            const u = users[idToken];
            return new Response(JSON.stringify(u ? { users: [u] } : { error: { message: "INVALID_ID_TOKEN" } }), { status: u ? 200 : 400 });
        }
        return real(url, opts);
    };
    return () => { global.fetch = real; };
}

test("Firebase/Google sign-in: refuses unverified emails, links verified ones to the existing account", async (t) => {
    if (h.skip(t)) return;
    const { User } = h.models();
    await h.user({ username: "existing", email: "linked@example.com" });
    const restore = mockFirebase({
        unverified: { email: "linked@example.com", emailVerified: false, displayName: "Attacker" },
        good_existing: { email: "Linked@Example.com", emailVerified: true, displayName: "Linked Person" },
        good_new: { email: "brandnew@example.com", emailVerified: true, displayName: "Brand New" },
    });
    try {
        const before = await User.countDocuments();
        const cl = h.client();
        let r = await cl.postJson("/auth/firebase", { idToken: "unverified" });
        assert.equal(r.status, 403, "must not log into someone else's account via an unverified email");
        assert.equal((await cl.get("/favourites")).status, 302);
        assert.equal(await User.countDocuments(), before);

        r = await cl.postJson("/auth/firebase", { idToken: "bad-token" });
        assert.equal(r.status, 401);
        assert.equal((await cl.postJson("/auth/firebase", {})).status, 400);
        assert.equal((await cl.postJson("/auth/firebase", { idToken: { $ne: 1 } })).status, 400);
        assert.equal((await cl.postJson("/auth/firebase", { idToken: "good_existing" }, { csrf: false })).status, 403); // CSRF still enforced

        r = await cl.postJson("/auth/firebase", { idToken: "good_existing", next: "/trips" });
        assert.equal(r.status, 200);
        assert.equal(JSON.parse(r.text).redirect, "/trips");
        assert.equal(await User.countDocuments(), before, "linked to the existing account; no duplicate created");
        assert.equal((await User.findOne({ username: "existing" })).emailVerified, true);
        assert.match((await cl.get("/listings")).text, /Signed in as/);

        const other = h.client();
        r = await other.postJson("/auth/firebase", { idToken: "good_new", next: "//evil.com" });
        assert.equal(JSON.parse(r.text).redirect, "/listings", "open redirect refused");
        assert.equal(await User.countDocuments(), before + 1);
        const created = await User.findOne({ email: "brandnew@example.com" });
        assert.equal(created.emailVerified, true);
        assert.match(created.username, /^BrandNew/);
    } finally {
        restore();
    }
});

test("private pages 302 to /login?next=… and are never indexable", async (t) => {
    if (h.skip(t)) return;
    const anon = h.client();
    for (const path of ["/trips", "/favourites", "/profile", "/listings/new"]) {
        const r = await anon.get(path);
        assert.equal(r.status, 302, path);
        assert.equal(r.location, `/login?next=${encodeURIComponent(path)}`, path);
    }
    await h.user({ username: "privacy" });
    const cl = h.client();
    await cl.login("privacy");
    for (const path of ["/trips", "/favourites", "/profile"]) {
        const r = await cl.get(path);
        assert.equal(r.status, 200, path);
        assert.match(r.headers.get("x-robots-tag") || "", /noindex/, path);
        assert.match(r.text, /<meta name="robots" content="noindex, follow">/, path);
    }
    for (const path of ["/login", "/signup", "/forgot"]) {
        assert.match((await anon.get(path)).text, /<meta name="robots" content="noindex/, path);
    }
});

test("profile: display name, bio and removal", async (t) => {
    if (h.skip(t)) return;
    const { User } = h.models();
    await h.user({ username: "profiler" });
    const cl = h.client();
    await cl.login("profiler");
    const r = await cl.post("/profile", { displayName: "Pro Filer", bio: "Hello <b>world</b>" });
    assert.equal(r.location, "/profile");
    const row = await User.findOne({ username: "profiler" });
    assert.equal(row.displayName, "Pro Filer");
    const page = await cl.get("/profile");
    assert.ok(page.text.includes("Hello &lt;b&gt;world&lt;/b&gt;"), "bio is HTML-escaped");
    assert.equal((await cl.post("/profile", { displayName: "x".repeat(61) })).status, 400);
});
