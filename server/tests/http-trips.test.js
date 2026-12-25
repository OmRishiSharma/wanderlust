// Trip planning: ownership, days, activities, costs, duplicating and sharing.
const h = require("./helpers/harness")("trips");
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
const manali = { title: "Manali Adventure Trip", destination: "Manali", startDate: "2027-03-10", endDate: "2027-03-13", travellers: 2, budget: 40000 };

let owner, other, anon, trip;
test.before(async () => {
    await h.start();
    if (!h.dbUp) return;
    await require("../seeds/destinations").seedDestinations();
    owner = await api("tara");
    other = await api("uma");
    anon = await api();
    trip = (await owner.call("POST", "/trips", manali)).body.trip;
});
test.after(h.stop);

const at = (dayIndex) => `/trips/${trip.id}/days/${trip.days[dayIndex].id}/activities`;
const titles = (day) => day.activities.map((a) => a.title);

test("creating a trip makes one day per date and recognises a catalogue destination", async (t) => {
    if (h.skip(t)) return;
    assert.equal(trip.dayCount, 4);
    assert.deepEqual(trip.days.map((d) => d.date), ["2027-03-10", "2027-03-11", "2027-03-12", "2027-03-13"]);
    assert.equal(trip.guide.slug, "manali");
    const elsewhere = (await owner.call("POST", "/trips", { ...manali, destination: "Spiti" })).body.trip;
    assert.equal(elsewhere.guide, null);
    assert.equal(elsewhere.destination, "Spiti");
    for (const bad of [{ endDate: "2027-03-09" }, { endDate: "2027-05-01" }, { startDate: "2027-02-30" }, { travellers: 0 }, { title: "" }]) {
        assert.equal((await owner.call("POST", "/trips", { ...manali, ...bad })).status, 400, JSON.stringify(bad));
    }
});

test("activities: add, edit, reorder, move between days, delete; costs add up", async (t) => {
    if (h.skip(t)) return;
    for (const title of ["Hadimba Temple", "Old Manali", "Mall Road"]) await owner.call("POST", at(0), { title });
    let now = (await owner.call("POST", at(1), { title: "Solang Valley", cost: 3000, startTime: "09:00", durationMinutes: 240, lat: 32.317, lng: 77.155 })).body.trip;
    const [temple, old] = now.days[0].activities;
    const solang = now.days[1].activities[0];
    assert.deepEqual(solang.coordinates, [77.155, 32.317]);

    now = (await owner.call("PATCH", `/trips/${trip.id}/activities/${temple.id}`, { cost: 100, currency: "INR", notes: "Booking ref 42" })).body.trip;
    assert.deepEqual(now.cost.perDay, [100, 3000, 0, 0]);
    assert.equal(now.cost.total, 3100);
    assert.equal(now.cost.remaining, 36900);
    assert.equal(now.cost.perTraveller, 1550);

    now = (await owner.call("PUT", `/trips/${trip.id}/activities/${old.id}/position`, { dayId: trip.days[0].id, index: 0 })).body.trip;
    assert.deepEqual(titles(now.days[0]), ["Old Manali", "Hadimba Temple", "Mall Road"]);
    now = (await owner.call("PUT", `/trips/${trip.id}/activities/${old.id}/position`, { dayId: trip.days[2].id, index: 9 })).body.trip;
    assert.deepEqual(titles(now.days[2]), ["Old Manali"]);
    assert.deepEqual(titles(now.days[0]), ["Hadimba Temple", "Mall Road"]);
    now = (await owner.call("DELETE", `/trips/${trip.id}/activities/${old.id}`)).body.trip;
    assert.equal(now.activityCount, 3);

    for (const bad of [{ title: "x", startTime: "25:00" }, { title: "x", lat: 10 }, { title: "x", cost: -1 }, {}]) {
        assert.equal((await owner.call("POST", at(0), bad)).status, 400, JSON.stringify(bad));
    }
});

test("nobody else can read or change a trip", async (t) => {
    if (h.skip(t)) return;
    const day = trip.days[0].id;
    const activity = (await owner.call("GET", `/trips/${trip.id}`)).body.trip.days[0].activities[0].id;
    const attempts = [
        ["GET", `/trips/${trip.id}`], ["PATCH", `/trips/${trip.id}`, { title: "Mine now" }], ["DELETE", `/trips/${trip.id}`],
        ["POST", `/trips/${trip.id}/duplicate`], ["POST", `/trips/${trip.id}/share`], ["DELETE", `/trips/${trip.id}/share`],
        ["PATCH", `/trips/${trip.id}/days/${day}`, { title: "x" }], ["POST", at(0), { title: "x" }],
        ["PATCH", `/trips/${trip.id}/activities/${activity}`, { title: "x" }], ["DELETE", `/trips/${trip.id}/activities/${activity}`],
        ["PUT", `/trips/${trip.id}/activities/${activity}/position`, { dayId: day, index: 0 }],
    ];
    for (const [method, path, data] of attempts) {
        assert.equal((await other.call(method, path, data)).status, 404, `${method} ${path}`);
        assert.equal((await anon.call(method, path, data)).status, 401, `anon ${method} ${path}`);
    }
    // another trip's day can't be reached through one's own trip either
    const theirs = (await other.call("POST", "/trips", manali)).body.trip;
    assert.equal((await other.call("POST", `/trips/${theirs.id}/days/${day}/activities`, { title: "x" })).status, 404);
    assert.equal((await other.call("GET", "/trips")).body.trips.length, 1);
});

test("changing dates keeps the plan and protects planned days", async (t) => {
    if (h.skip(t)) return;
    let now = (await owner.call("PATCH", `/trips/${trip.id}`, { startDate: "2027-03-11", endDate: "2027-03-15" })).body.trip;
    assert.equal(now.dayCount, 5);
    assert.deepEqual(titles(now.days[1]), ["Solang Valley"]);
    assert.equal(now.days[1].date, "2027-03-12");
    const refused = await owner.call("PATCH", `/trips/${trip.id}`, { endDate: "2027-03-11" });
    assert.equal(refused.status, 409);
    assert.equal((await owner.call("GET", `/trips/${trip.id}`)).body.trip.dayCount, 5);
    now = (await owner.call("PATCH", `/trips/${trip.id}`, { endDate: "2027-03-11", removeExtraDays: true })).body.trip;
    assert.equal(now.dayCount, 1);
});

test("duplicate copies the plan; a shared link hides private details and can be revoked", async (t) => {
    if (h.skip(t)) return;
    const copy = (await owner.call("POST", `/trips/${trip.id}/duplicate`)).body.trip;
    assert.equal(copy.title, "Copy of Manali Adventure Trip");
    assert.equal(copy.activityCount, 2);
    assert.equal(copy.shareToken, null);

    const { token } = (await owner.call("POST", `/trips/${trip.id}/share`)).body;
    const seen = await anon.call("GET", `/shared/${token}`);
    assert.equal(seen.status, 200);
    const text = JSON.stringify(seen.body);
    assert.ok(text.includes("Hadimba Temple"));
    for (const secret of ["Booking ref", "budget", "cost", "tara", "notes"]) assert.ok(!text.includes(secret), secret);
    await owner.call("DELETE", `/trips/${trip.id}/share`);
    assert.equal((await anon.call("GET", `/shared/${token}`)).status, 404);
});

test("deleting a trip removes its days; the dashboard lists planned trips", async (t) => {
    if (h.skip(t)) return;
    const ItineraryDay = require("../src/modules/itinerary/itineraryDay.model");
    assert.ok((await owner.call("GET", "/me/dashboard")).body.trips.length >= 1);
    assert.equal((await owner.call("DELETE", `/trips/${trip.id}`)).status, 200);
    assert.equal(await ItineraryDay.countDocuments({ trip: trip.id }), 0);
});
