// WanderAI against a stand-in for the provider: structured replies, saving, changing,
// limits, retries, ownership and the basic mode used when the model is unavailable.
const http = require("node:http");

// what the next provider calls answer with: an object, a raw string, or { status }
const script = [];
const seen = [];
const provider = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
        seen.push({ url: req.url, key: req.headers["x-goog-api-key"], body: JSON.parse(raw) });
        const next = script.shift() || { status: 503 };
        if (next.status) return res.writeHead(next.status).end("{}");
        const text = typeof next === "string" ? next : JSON.stringify(next);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50 } }));
    });
});
provider.listen(0);
process.env.GEMINI_API_KEY = "test-key";
process.env.GEMINI_BASE_URL = `http://127.0.0.1:${provider.address().port}`;
process.env.AI_DAILY_REQUESTS = "12";

const h = require("./helpers/harness")("ai");
const test = require("node:test");
const assert = require("node:assert/strict");
const json = (res) => JSON.parse(res.text);

async function api(username) {
    const c = h.client();
    c.csrf = json(await c.get("/api/v1/csrf")).csrfToken;
    if (username) {
        await h.user({ username });
        c.csrf = json(await c.postJson("/api/v1/auth/login", { username, password: h.PASSWORD })).csrfToken;
    }
    c.call = async (method, path, data) => {
        const res = await c.request(`/api/v1${path}`, {
            method,
            headers: { "content-type": "application/json", accept: "application/json", "x-csrf-token": c.csrf },
            body: data ? JSON.stringify(data) : undefined,
        });
        return { status: res.status, body: json(res) };
    };
    return c;
}

let owner, other, chat;
test.before(async () => {
    await h.start();
    if (!h.dbUp) return;
    await require("../seeds/destinations").seedDestinations();
    owner = await api("vera");
    other = await api("wim");
    chat = (await owner.call("POST", "/ai/conversations")).body.conversation;
});
test.after(async () => {
    provider.close();
    await h.stop();
});

const say = async (text, extra) => {
    const res = await owner.call("POST", `/ai/conversations/${chat.id}/messages`, { text, ...extra });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return { ...res.body, last: res.body.conversation.messages.at(-1) };
};
const planned = {
    kind: "plan",
    reply: "Here is a two day plan.",
    plan: {
        title: "Manali break",
        destination: "Manali",
        days: [
            { number: 1, title: "Old town", activities: [{ title: "Hadimba Temple", type: "sight", startTime: "09:00", cost: 100, notes: "Go early" }] },
            { number: 2, title: "Valley", activities: [{ title: "Solang Valley", type: "nonsense", startTime: "late" }] },
        ],
    },
};
let trip;

test("a plan is validated, located from the guide and saved only once", async (t) => {
    if (h.skip(t)) return;
    script.push(planned);
    const { last, conversation } = await say("Plan 2 days in Manali");
    assert.equal(conversation.title, "Plan 2 days in Manali");
    assert.equal(last.source, "ai");
    assert.equal(last.data.plan.days[0].activities[0].coordinates.length, 2);
    assert.deepEqual([last.data.plan.days[1].activities[0].type, last.data.plan.days[1].activities[0].startTime], ["other", ""]);
    const sent = seen.at(-1);
    assert.equal(sent.key, "test-key");
    assert.ok(!sent.url.includes("test-key"), "the key never goes in the URL");
    assert.equal(sent.body.generationConfig.responseMimeType, "application/json");
    assert.ok(!JSON.stringify(sent.body).includes("vera"), "no account details are sent");
    assert.equal((await owner.call("GET", "/trips")).body.trips.length, 0, "a proposal writes nothing");

    const path = `/ai/conversations/${chat.id}/messages/${last.id}/save`;
    assert.equal((await other.call("POST", path, { startDate: "2027-04-01" })).status, 404);
    const saves = await Promise.all([1, 2].map(() => owner.call("POST", path, { startDate: "2027-04-01", travellers: 2, budget: 9000 })));
    assert.deepEqual(saves.map((r) => r.status).sort(), [201, 409]);
    trip = saves.find((r) => r.status === 201).body.trip;
    assert.deepEqual([trip.endDate, trip.days[0].activities[0].notes, trip.cost.total], ["2027-04-02", "Go early", 100]);
    assert.equal((await owner.call("GET", "/trips")).body.trips.length, 1);
});

test("changes replace only the named day, keep what was kept, and refuse a stale plan", async (t) => {
    if (h.skip(t)) return;
    const temple = trip.days[0].activities[0];
    const change = {
        kind: "changes",
        reply: "More adventure on day 2.",
        changes: { days: [{ number: 2, activities: [{ title: "Paragliding", type: "activity", startTime: "10:00", cost: 2500 }] }, { number: 9, activities: [] }] },
    };
    script.push(change);
    const first = (await say("Change my second day to include more adventure")).last;
    const context = seen.at(-1).body.systemInstruction.parts[0].text;
    assert.ok(context.includes("Solang Valley") && !context.includes("Go early"), "the plan is sent, private notes are not");
    assert.equal((await owner.call("GET", `/trips/${trip.id}`)).body.trip.days[1].activities[0].title, "Solang Valley", "not applied yet");

    // the traveller edits day 2 first: the old suggestion no longer fits
    await owner.call("POST", `/trips/${trip.id}/days/${trip.days[1].id}/activities`, { title: "Lunch" });
    const apply = (id) => owner.call("POST", `/ai/conversations/${chat.id}/messages/${id}/apply`);
    assert.equal((await apply(first.id)).status, 409);

    script.push(change);
    const second = (await say("Try again")).last;
    const done = await apply(second.id);
    assert.equal(done.status, 200);
    assert.deepEqual(done.body.trip.days[1].activities.map((a) => a.title), ["Paragliding"]);
    assert.equal(done.body.trip.days[0].activities[0].id, temple.id, "day 1 is untouched");
    assert.equal((await apply(second.id)).status, 409);

    script.push({ kind: "changes", reply: "Earlier start.", changes: { days: [{ number: 1, activities: [{ title: "x", type: "sight", startTime: "07:00", keepId: temple.id }] }] } });
    const third = (await say("Start day 1 earlier")).last;
    const kept = (await apply(third.id)).body.trip.days[0].activities[0];
    assert.deepEqual([kept.title, kept.notes, kept.startTime, kept.cost], ["Hadimba Temple", "Go early", "07:00", 100]);
});

test("budgets are summed by the server; bad output and outages are retried, then basic mode", async (t) => {
    if (h.skip(t)) return;
    script.push("not json", { kind: "budget", reply: "Estimate.", budget: { items: [{ category: "Stay", amount: 4000 }, { category: "Food", amount: 1000 }] } });
    let calls = seen.length;
    const budget = (await say("What will it cost?")).last;
    assert.equal(seen.length - calls, 2);
    assert.deepEqual([budget.data.budget.total, budget.data.budget.perTraveller], [5000, 2500]);

    calls = seen.length; // the stand-in answers 503 from here
    const down = (await say("What should I pack?")).last;
    assert.equal(seen.length - calls, 3, "one try and two retries");
    assert.equal(down.source, "basic");
    assert.match(down.text, /unavailable/);
    assert.equal(down.data.kind, "packing");

    script.push({ status: 400 });
    calls = seen.length;
    await say("Hello there", { tripId: "" });
    assert.equal(seen.length - calls, 1, "a rejected request is not retried");
});

test("conversations are private, limited per day and removable", async (t) => {
    if (h.skip(t)) return;
    assert.equal((await other.call("GET", `/ai/conversations/${chat.id}`)).status, 404);
    assert.equal((await other.call("POST", `/ai/conversations/${chat.id}/messages`, { text: "hi there" })).status, 404);
    const theirs = (await other.call("POST", "/ai/conversations")).body.conversation;
    assert.equal((await other.call("POST", `/ai/conversations/${theirs.id}/messages`, { text: "Change day 1", tripId: trip.id })).status, 404);
    assert.equal((await (await api()).call("GET", "/ai/status")).status, 401);
    assert.equal((await owner.call("POST", `/ai/conversations/${chat.id}/messages`, { text: "x".repeat(1001) })).status, 400);

    let left = (await owner.call("GET", "/ai/status")).body.remaining;
    while (left--) {
        script.push({ kind: "answer", reply: "Sure." });
        await say("Tell me more");
    }
    const calls = seen.length;
    const over = (await say("Plan 3 days in Jaipur", { tripId: "" })).last;
    assert.equal(seen.length, calls, "no provider call over the limit");
    assert.match(over.text, /today's AI limit/);
    assert.equal(over.data.kind, "plan");

    assert.equal((await owner.call("DELETE", `/ai/conversations/${chat.id}`)).status, 200);
    assert.equal((await owner.call("GET", "/ai/conversations")).body.conversations.length, 0);
});

// the real provider answers HTTP 400 to nested length limits, which a stand-in cannot show
test("the schema sent to the model carries no length limits", () => {
    assert.doesNotMatch(JSON.stringify(require("../src/modules/ai/schema").RESPONSE_SCHEMA), /"(maxItems|minItems|maxLength)":/);
});
