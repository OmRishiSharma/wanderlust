// Budgets, expenses, receipts, splitting, the CSV report and budget suggestions.
const http = require("node:http");

let next = { status: 503 };
const sent = [];
const provider = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
        sent.push(raw);
        if (next.status) return res.writeHead(next.status).end("{}");
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(next) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 } }));
    });
});
provider.listen(0);
process.env.GEMINI_API_KEY = "test-key";
process.env.GEMINI_BASE_URL = `http://127.0.0.1:${provider.address().port}`;

const h = require("./helpers/harness")("expenses");
const test = require("node:test");
const assert = require("node:assert/strict");
const json = (res) => JSON.parse(res.text);

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
let owner, other, trip, base, people;

async function api(username) {
    const c = h.client();
    c.csrf = json(await c.get("/api/v1/csrf")).csrfToken;
    await h.user({ username });
    c.csrf = json(await c.postJson("/api/v1/auth/login", { username, password: h.PASSWORD })).csrfToken;
    c.call = async (method, path, data) => {
        const res = await c.request(`/api/v1${path}`, {
            method,
            headers: { "content-type": "application/json", accept: "application/json", "x-csrf-token": c.csrf },
            body: data ? JSON.stringify(data) : undefined,
        });
        return { status: res.status, body: json(res) };
    };
    c.attach = async (path, bytes, type) => {
        const form = new FormData();
        form.append("receipt", new Blob([bytes], { type }), "bill");
        const res = await fetch(`${c.base}/api/v1${path}`, { method: "PUT", headers: { cookie: c.cookie(), "x-csrf-token": c.csrf }, body: form });
        return { status: res.status, body: await res.json() };
    };
    return c;
}

test.before(async () => {
    await h.start();
    if (!h.dbUp) return;
    await require("../seeds/destinations").seedDestinations();
    owner = await api("noor");
    other = await api("omar");
    trip = (await owner.call("POST", "/trips", { title: "Split, test", destination: "Manali", startDate: "2027-05-01", endDate: "2027-05-03", travellers: 3, budget: 10000 })).body.trip;
    base = `/trips/${trip.id}`;
});
test.after(async () => {
    provider.close();
    await h.stop();
});

const spend = async (data) => {
    const res = await owner.call("POST", `${base}/expenses`, { spentOn: "2027-05-01", ...data });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body;
};

test("budgets, totals by category and day, and warnings", async (t) => {
    if (h.skip(t)) return;
    const empty = (await owner.call("GET", `${base}/budget`)).body;
    assert.deepEqual([empty.budget.total, empty.spent, empty.remaining, empty.daily.length], [10000, 0, 10000, 3]);

    const set = (await owner.call("PUT", `${base}/budget`, { total: 10000, categories: { food: 2000, stay: 5000, transport: "" } })).body;
    assert.deepEqual([set.budget.allocated, set.budget.categories.food, set.budget.categories.transport], [7000, 2000, null]);

    await spend({ title: "Dinner", amount: 2500, category: "food", method: "upi" });
    const seen = await spend({ title: "Advance", amount: 6000, category: "stay", spentOn: "2027-04-10" });
    assert.deepEqual([seen.spent, seen.remaining, seen.used, seen.byCategory.food, seen.perTraveller.spent], [8500, 1500, 85, 2500, 2833.33]);
    assert.deepEqual(seen.daily.map((d) => [d.date, d.total, d.inTrip]), [["2027-04-10", 6000, false], ["2027-05-01", 2500, true], ["2027-05-02", 0, true], ["2027-05-03", 0, true]]);
    const messages = seen.warnings.map((w) => w.message).join(" | ");
    assert.match(messages, /85% of the trip budget/);
    assert.match(messages, /Food is over its budget/);
    assert.match(messages, /Accommodation is over its budget/);

    for (const bad of [{ title: "x", amount: 0 }, { title: "x", amount: 5, category: "bribes" }, { amount: 5 }, { title: "x", amount: 5, spentOn: "2027-02-30" }]) {
        assert.equal((await owner.call("POST", `${base}/expenses`, { spentOn: "2027-05-01", ...bad })).status, 400, JSON.stringify(bad));
    }
    assert.equal((await owner.call("POST", `${base}/expenses`, { title: "x", amount: 5, spentOn: "2027-05-01", currency: "JPY" })).status, 503, "no live rate, no guess");
});

test("foreign amounts keep their rate; edits and deletes", async (t) => {
    if (h.skip(t)) return;
    const added = await spend({ title: "Museum", amount: 10, currency: "USD", category: "activity" });
    const museum = added.expenses.find((e) => e.id === added.savedId);
    assert.deepEqual([museum.amount, museum.currency, museum.value], [10, "USD", 880]);
    const edited = (await owner.call("PATCH", `${base}/expenses/${museum.id}`, { title: "City museum", notes: "two tickets" })).body;
    assert.equal(edited.expenses.find((e) => e.id === museum.id).value, 880);
    const gone = (await owner.call("DELETE", `${base}/expenses/${museum.id}`)).body;
    assert.equal(gone.spent, 8500);
    assert.equal((await owner.call("DELETE", `${base}/expenses/${museum.id}`)).status, 404);
});

test("splitting between people balances to zero", async (t) => {
    if (h.skip(t)) return;
    const set = (await owner.call("PUT", `${base}/people`, { people: [{ name: "Asha" }, { name: "Ben" }, { name: "Chen" }] })).body;
    people = set.people.map((p) => p.id);
    assert.equal((await owner.call("PUT", `${base}/people`, { people: [{ name: "Al" }, { name: "al" }] })).status, 400);
    const [asha, ben, chen] = people;

    for (const e of set.expenses) await owner.call("DELETE", `${base}/expenses/${e.id}`);
    await spend({ title: "Taxi", amount: 100, paidBy: asha });
    const after = await spend({ title: "Lunch", amount: 300, paidBy: ben, splitBetween: [asha, ben] });
    const balance = Object.fromEntries(after.split.balances.map((b) => [b.name, b.balance]));
    assert.deepEqual(balance, { Asha: -83.34 + 0, Ben: 116.67, Chen: -33.33 });
    assert.equal(after.split.balances.reduce((n, b) => n + Math.round(b.balance * 100), 0), 0);
    assert.deepEqual(after.split.payments.map((p) => [p.from, p.to, p.amount]), [[asha, ben, 83.34], [chen, ben, 33.33]]);

    assert.equal((await owner.call("POST", `${base}/expenses`, { title: "x", amount: 1, spentOn: "2027-05-01", paidBy: "a".repeat(24) })).status, 400);
    const without = after.people.filter((p) => p.id !== ben);
    assert.equal((await owner.call("PUT", `${base}/people`, { people: without })).status, 409, "Ben is in an expense");
    assert.equal((await owner.call("PUT", `${base}/people`, { people: after.people.filter((p) => p.id !== chen) })).status, 200);
});

test("receipts are checked, private and removed with their expense", async (t) => {
    if (h.skip(t)) return;
    const added = await spend({ title: "Fuel", amount: 900, category: "transport" });
    const path = `${base}/expenses/${added.savedId}/receipt`;
    assert.equal((await owner.attach(path, Buffer.from("<script>alert(1)</script>"), "image/png")).status, 400);
    assert.equal((await owner.attach(path, Buffer.alloc(4 * 1024 * 1024), "image/png")).status, 413);
    const done = await owner.attach(path, PNG, "image/png");
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.deepEqual(done.body.expenses.find((e) => e.id === added.savedId).receipt, { type: "image/png", size: PNG.length });

    const got = await fetch(`${h.base}/api/v1${path}`, { headers: { cookie: owner.cookie() } });
    assert.equal(got.status, 200);
    assert.equal(got.headers.get("content-type"), "image/png");
    assert.equal(got.headers.get("x-content-type-options"), "nosniff");
    assert.match(got.headers.get("cache-control"), /no-store/);
    assert.deepEqual(Buffer.from(await got.arrayBuffer()), PNG);
    assert.equal((await fetch(`${h.base}/api/v1${path}`)).status, 401);
    assert.equal((await other.request(`/api/v1${path}`)).status, 404);

    const Receipt = require("../src/modules/expenses/receipt.model");
    await owner.call("DELETE", `${base}/expenses/${added.savedId}`);
    assert.equal(await Receipt.countDocuments(), 0);
});

test("the CSV report defuses formulas", async (t) => {
    if (h.skip(t)) return;
    await spend({ title: '=HYPERLINK("x")', amount: 50, notes: "one, two" });
    const res = await owner.request(`/api/v1${base}/expenses.csv`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-disposition"), /split-test-expenses\.csv/);
    assert.ok(res.text.includes(`"'=HYPERLINK(""x"")"`), res.text);
    assert.ok(res.text.includes('"one, two"'));
    assert.match(res.text, /Total spent,,,,450/);
});

test("nobody else can see or change a trip's money", async (t) => {
    if (h.skip(t)) return;
    const mine = (await owner.call("GET", `${base}/budget`)).body.expenses[0].id;
    const tries = [["GET", "/budget"], ["PUT", "/budget", { total: 1, categories: {} }], ["PUT", "/people", { people: [] }], ["POST", "/budget/recommend"], ["GET", "/expenses.csv"],
        ["POST", "/expenses", { title: "x", amount: 1, spentOn: "2027-05-01" }], ["PATCH", `/expenses/${mine}`, { title: "x" }], ["DELETE", `/expenses/${mine}`]];
    for (const [method, path, data] of tries) {
        const res = await other.request(`/api/v1${base}${path}`, {
            method,
            headers: { "content-type": "application/json", accept: "application/json", "x-csrf-token": other.csrf },
            body: data && JSON.stringify(data),
        });
        assert.equal(res.status, 404, `${method} ${path}`);
    }
    // an expense id from one trip cannot be reached through another
    const theirs = (await other.call("POST", "/trips", { title: "Mine", destination: "Goa", startDate: "2027-05-01", endDate: "2027-05-01" })).body.trip;
    assert.equal((await other.call("DELETE", `/trips/${theirs.id}/expenses/${mine}`)).status, 404);
});

test("budget advice: from the model, else from the guide, and changes nothing", async (t) => {
    if (h.skip(t)) return;
    next = { items: [{ category: "food", amount: 3000.4, note: "local places" }, { category: "food", amount: 500, note: "" }], advice: ["Book early."] };
    const ai = (await owner.call("POST", `${base}/budget/recommend`)).body;
    assert.deepEqual([ai.source, ai.items.find((i) => i.category === "food").amount, ai.items.length], ["ai", 3500, 6]);
    assert.ok(!/Asha|HYPERLINK|one, two|noor/.test(sent.at(-1)), "no names, titles or notes are sent");

    next = { status: 503 };
    const guide = (await owner.call("POST", `${base}/budget/recommend`)).body;
    assert.equal(guide.source, "guide");
    assert.match(guide.notice, /unavailable/);
    assert.ok(guide.items.find((i) => i.category === "stay").amount > 0);
    assert.equal((await owner.call("GET", `${base}/budget`)).body.budget.categories.food, 2000);
});

test("deleting the trip removes its expenses", async (t) => {
    if (h.skip(t)) return;
    await owner.call("DELETE", base);
    assert.equal(await require("../src/modules/expenses/expense.model").countDocuments({ trip: trip.id }), 0);
});
