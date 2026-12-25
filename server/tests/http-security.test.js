// Regression tests for weaknesses found in the security review.
const test = require("node:test");
const assert = require("node:assert/strict");
const { io } = require("socket.io-client");
const h = require("./helpers/harness");
const signIn = require("./helpers/api");

// The harness picks the database, so app code is only required inside the tests.
const harness = h("security");

test("redirect targets that normalise to another site are refused", () => {
    const { safeNext } = require("../src/utils/url");
    for (const bad of ["/.//evil.com", "/a/..//evil.com", "/%2e//evil.com", "//evil.com", "/\\evil.com"]) {
        assert.equal(safeNext(bad, "/x"), "/x", bad);
    }
    assert.equal(safeNext("/listings?page=2", "/x"), "/listings?page=2");
});

test("expense people cannot be listed twice", () => {
    const { validatePeople } = require("../src/modules/expenses/expenses.validation");
    const id = "a".repeat(24);
    assert.throws(() => validatePeople({ body: { people: [{ id, name: "A" }, { id, name: "B" }] } }, {}, () => {}), /duplicate/);
});

test.describe("sessions and the live connection", () => {
    const client = signIn(harness);
    let realtime;
    test.before(async () => {
        await harness.start();
        if (!harness.dbUp) return;
        realtime = require("../src/realtime");
        realtime.attach(harness.server, require("../src/app").get("sessions"));
    });
    test.after(async () => {
        await realtime?.close();
        await harness.stop();
    });

    const connect = (c) =>
        new Promise((resolve, reject) => {
            const socket = io(harness.base, { extraHeaders: { cookie: c.cookie() }, transports: ["websocket"], reconnection: false });
            socket.once("connect", () => resolve(socket));
            socket.once("connect_error", reject);
        });

    test("junk sent over the live connection does not stop the server", async (t) => {
        if (harness.skip(t)) return;
        const c = await client("junk_sender");
        const socket = await connect(c);
        for (const junk of [{ toString: 1 }, null, 5, ["x"]]) {
            socket.emit("leave", junk);
            assert.equal(await socket.timeout(2000).emitWithAck("join", junk), false);
        }
        assert.equal((await c.call("GET", "/health")).status, 200);
        socket.close();
    });

    test("logging out closes that browser's live connection", async (t) => {
        if (harness.skip(t)) return;
        const c = await client("leaving_now");
        const socket = await connect(c);
        const closed = new Promise((resolve) => socket.once("disconnect", resolve));
        await c.call("POST", "/auth/logout");
        assert.equal(await closed, "io server disconnect");
    });

    test("an old sign-in does not carry over to a new account with the same name", async (t) => {
        if (harness.skip(t)) return;
        const c = await client("reused_name");
        const User = harness.models().User;
        await User.deleteOne({ _id: c.user._id });
        await harness.user({ username: "reused_name", email: "someone.else@example.com" });
        assert.equal((await c.call("GET", "/auth/me")).body.user, null);
    });

    test("deleting an account does not give back the site's AI allowance", async (t) => {
        if (harness.skip(t)) return;
        const AiUsage = require("../src/modules/ai/aiUsage.model");
        const c = await client("spent_quota");
        await AiUsage.create({ user: c.user._id, day: "2026-01-01", requests: 40 });
        await require("../src/modules/ai/ai.service").removeForUser(c.user._id);
        assert.equal(await AiUsage.countDocuments({ user: c.user._id }), 1);
    });
});

test.describe("speed measurements", () => {
    const vitals = h("vitals");
    const client = signIn(vitals);
    test.before(vitals.start);
    test.after(vitals.stop);

    const beacon = (body, headers = {}) =>
        fetch(`${vitals.base}/api/v1/vitals`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

    test("are counted without a token or a session, and only admins read them", async (t) => {
        if (vitals.skip(t)) return;
        const ok = await beacon({ metric: "LCP", rating: "good", page: "explore" });
        assert.equal(ok.status, 204);
        assert.equal(ok.headers.get("set-cookie"), null);
        await beacon({ metric: "LCP", rating: "poor", page: "reset/some-secret-token" });
        assert.equal((await beacon({ metric: "nonsense", rating: "good", page: "home" })).status, 400);
        assert.equal((await beacon({ metric: "LCP", rating: "good", page: "home" }, { "sec-fetch-site": "cross-site" })).status, 403);

        const admin = await client("vitals_admin", { role: "admin" });
        const { body } = await admin.call("GET", "/admin/vitals");
        assert.deepEqual(body.items.map((i) => [i.page, i.samples]).sort(), [["explore", 1], ["other", 1]]);
        const user = await client("vitals_user");
        assert.equal((await user.call("GET", "/admin/vitals")).status, 403);
    });
});
