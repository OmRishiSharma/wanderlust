// Maps and smart tools against a stand-in for the outside services.
const { server, travelEnv } = require("../../e2e/fake-travel");
server.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
Object.assign(process.env, travelEnv(base));

const h = require("./helpers/harness")("tools");
const test = require("node:test");
const assert = require("node:assert/strict");
const json = (res) => JSON.parse(res.text);

let owner, other, guest, trip;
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

test.before(async () => {
    await h.start();
    if (!h.dbUp) return;
    owner = await api("ravi");
    other = await api("sana");
    guest = await api();
    trip = (await owner.call("POST", "/trips", { title: "Route test", destination: "Manali", startDate: "2027-05-01", endDate: "2027-05-02" })).body.trip;
});
test.after(async () => {
    server.close();
    await h.stop();
});

test("weather comes with labels and advice", async (t) => {
    if (h.skip(t)) return;
    const { body, status } = await guest.call("GET", "/tools/weather?lat=32.2&lng=77.1");
    assert.equal(status, 200);
    assert.deepEqual([body.current.temperature, body.current.label, body.days.length], [21, "Partly cloudy", 16]);
    assert.equal(body.days[0].label, "Rain");
    assert.equal(body.days[0].tips.length, 3, "rain, heat and sun");
    assert.deepEqual(body.days[1].tips, []);
    assert.equal((await guest.call("GET", "/tools/weather?lat=200&lng=1")).status, 400);
});

test("routes, nearby sights and place search", async (t) => {
    if (h.skip(t)) return;
    const route = await guest.call("GET", "/tools/route?points=77.18,32.24;77.19,32.25&mode=foot");
    assert.equal(route.status, 200);
    assert.ok(route.body.distanceKm > 1 && route.body.durationMin > 10);
    const ocean = await guest.call("GET", "/tools/route?points=-74,40.7;139.7,35.7");
    assert.equal(ocean.status, 422);
    assert.match(ocean.body.error.message, /No route/);
    for (const bad of ["1,2", "1,2;x,y", "1,2;300,2"]) assert.equal((await guest.call("GET", `/tools/route?points=${bad}`)).status, 400, bad);

    const near = await guest.call("GET", "/tools/nearby?lat=32.2&lng=77.1&radius=3");
    assert.deepEqual(near.body.places.map((p) => p.name), ["Old Fort", "Riverside Temple"], "a district is not a sight");

    assert.equal((await guest.call("GET", "/tools/places?q=temple")).status, 401);
    const found = await owner.call("GET", "/tools/places?q=Hadimba%20Temple");
    assert.deepEqual(found.body.places[0].coordinates, [77.18, 32.25]);
});

test("currency conversion says when the rates were published", async (t) => {
    if (h.skip(t)) return;
    const { body } = await guest.call("GET", "/tools/rates?from=inr&to=JPY&amount=900");
    assert.deepEqual([body.converted, body.live, body.updatedAt], [1500, true, "2026-12-01T00:00:00.000Z"]);
    assert.equal((await guest.call("GET", "/tools/rates?from=INR&to=ZZZ")).status, 400);
    assert.ok((await guest.call("GET", "/tools/currencies")).body.currencies.includes("JPY"));
});

test("a day's route, a quicker order and applying it", async (t) => {
    if (h.skip(t)) return;
    const day = trip.days[0];
    const add = async (title, lat, lng) => {
        const res = await owner.call("POST", `/trips/${trip.id}/days/${day.id}/activities`, { title, ...(lat && { lat, lng }) });
        return res.body.trip.days[0].activities.at(-1).id;
    };
    const path = `/trips/${trip.id}/days/${day.id}/route`;
    const a = await add("South", 32.0, 77.0);
    assert.equal((await owner.call("GET", path)).status, 422, "one place is not a route");
    const b = await add("Far north", 32.3, 77.0);
    const free = await add("Lunch somewhere");
    const c = await add("Middle", 32.1, 77.0);

    const res = await owner.call("GET", path);
    assert.equal(res.status, 200);
    assert.deepEqual([res.body.legs.length, res.body.skipped], [2, 1]);
    assert.deepEqual(res.body.suggestion.titles, ["South", "Middle", "Far north"]);
    assert.deepEqual(res.body.suggestion.activityIds, [a, c, free, b], "the unplaced activity keeps its slot");
    assert.ok(res.body.suggestion.savedMin >= 5);
    assert.equal((await other.call("GET", path)).status, 404);

    const order = `/trips/${trip.id}/days/${day.id}/order`;
    assert.equal((await other.call("PUT", order, { activityIds: [a, c, free, b] })).status, 404);
    assert.equal((await owner.call("PUT", order, { activityIds: [a, c, b] })).status, 409, "must list every activity");
    const done = await owner.call("PUT", order, { activityIds: res.body.suggestion.activityIds });
    assert.deepEqual(done.body.trip.days[0].activities.map((x) => x.title), ["South", "Middle", "Lunch somewhere", "Far north"]);
    assert.equal((await owner.call("GET", path)).body.suggestion, null, "already the quickest");
});

test("the best order is found for a zigzag", () => {
    const { bestOrder } = require("../src/modules/tools/routing");
    const at = [0, 9, 1, 8, 2, 7, 3];
    const matrix = at.map((x) => at.map((y) => Math.abs(x - y)));
    assert.deepEqual(bestOrder(matrix).map((i) => at[i]), [0, 1, 2, 3, 7, 8, 9]);
});
