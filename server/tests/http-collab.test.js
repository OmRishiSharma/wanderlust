// Shared trips: invitations, roles, permissions, suggestions, votes and live updates.
const h = require("./helpers/harness")("collab");
const test = require("node:test");
const assert = require("node:assert/strict");
const { io } = require("socket.io-client");
const signIn = require("./helpers/api")(h);

let owner, editor, viewer, outsider, trip, base, realtime;

const inviteAndJoin = async (who, username, role) => {
    assert.equal((await owner.call("POST", `${base}/invitations`, { username, role })).status, 201);
    const mine = (await who.call("GET", "/invitations")).body.invitations;
    assert.equal((await who.call("POST", `/invitations/${mine[0].id}/accept`)).body.tripId, trip.id);
};

test.before(async () => {
    await h.start();
    if (!h.dbUp) return;
    realtime = require("../src/realtime");
    realtime.attach(h.server, require("../src/app").get("sessions"));
    owner = await signIn("olga", { displayName: "Olga" });
    editor = await signIn("eddie");
    viewer = await signIn("vik");
    outsider = await signIn("zed");
    trip = (await owner.call("POST", "/trips", { title: "Together", destination: "Manali", startDate: "2027-05-01", endDate: "2027-05-02", budget: 5000 })).body.trip;
    base = `/trips/${trip.id}`;
});
test.after(async () => {
    await realtime?.close();
    await h.stop();
});

test("only the owner invites; an invitation gives no access until accepted", async (t) => {
    if (h.skip(t)) return;
    assert.equal((await outsider.call("POST", `${base}/invitations`, { username: "vik", role: "viewer" })).status, 404);
    assert.equal((await owner.call("POST", `${base}/invitations`, { username: "nobody_here", role: "viewer" })).status, 404);
    assert.equal((await owner.call("POST", `${base}/invitations`, { username: "olga", role: "viewer" })).status, 409);
    assert.equal((await owner.call("POST", `${base}/invitations`, { username: "vik", role: "owner" })).status, 400);
    await owner.call("POST", `${base}/invitations`, { username: "EDDIE", role: "editor" });
    assert.equal((await editor.call("GET", base)).status, 404);
    const [invite] = (await editor.call("GET", "/invitations")).body.invitations;
    assert.deepEqual([invite.title, invite.role, invite.from], ["Together", "editor", "Olga"]);
    assert.equal((await outsider.call("POST", `/invitations/${invite.id}/accept`)).status, 404, "not yours to accept");
    await editor.call("POST", `/invitations/${invite.id}/accept`);
    await inviteAndJoin(viewer, "vik", "viewer");

    const seen = (await editor.call("GET", base)).body.trip;
    assert.deepEqual([seen.role, seen.shareToken], ["editor", null]);
    assert.equal((await viewer.call("GET", "/trips")).body.trips[0].role, "viewer");
    const people = (await owner.call("GET", `${base}/budget`)).body.people.map((p) => p.name).sort();
    assert.deepEqual(people, ["Olga", "eddie", "vik"]);
});

test("each role can do exactly its part", async (t) => {
    if (h.skip(t)) return;
    const day = trip.days[0].id;
    const add = (who) => who.call("POST", `${base}/days/${day}/activities`, { title: "Walk" });
    assert.equal((await add(editor)).status, 201);
    assert.equal((await add(viewer)).status, 403);
    assert.equal((await add(outsider)).status, 404);

    const spend = (who) => who.call("POST", `${base}/expenses`, { title: "Tea", amount: 10, spentOn: "2027-05-01" });
    assert.equal((await spend(editor)).status, 201);
    assert.equal((await spend(viewer)).status, 403);
    assert.equal((await viewer.call("GET", `${base}/budget`)).status, 200);
    assert.equal((await viewer.call("PUT", `${base}/budget`, { total: 1, categories: {} })).status, 403);

    for (const [method, path, data] of [["PATCH", "", { title: "Taken over" }], ["DELETE", ""], ["POST", "/share"], ["DELETE", "/share"], ["POST", "/invitations", { username: "zed", role: "editor" }], ["PATCH", `/members/${viewer.user.id}`, { role: "editor" }], ["DELETE", `/members/${viewer.user.id}`]]) {
        assert.equal((await editor.call(method, `${base}${path}`, data)).status, 403, `${method} ${path}`);
    }
    // a member's copy is their own and carries no one along
    const copy = (await viewer.call("POST", `${base}/duplicate`)).body.trip;
    assert.equal(copy.role, "owner");
    assert.equal((await owner.call("GET", `/trips/${copy.id}`)).status, 404);
    assert.equal((await viewer.call("GET", `/trips/${copy.id}/members`)).body.members.length, 1);
});

test("suggestions and votes", async (t) => {
    if (h.skip(t)) return;
    const activity = (await owner.call("GET", base)).body.trip.days[0].activities[0].id;
    const made = (await viewer.call("POST", `${base}/suggestions`, { text: "Sissu", note: "waterfall" })).body;
    const idea = made.suggestions[0].id;
    await editor.call("PUT", `${base}/votes/${idea}`, { on: true });
    await editor.call("PUT", `${base}/votes/${idea}`, { on: true });
    const after = (await viewer.call("PUT", `${base}/votes/${activity}`, { on: true })).body;
    assert.deepEqual([after.suggestions[0].count, after.votes[activity].count, after.votes[activity].voted], [1, 1, true]);
    assert.equal((await outsider.call("PUT", `${base}/votes/${idea}`, { on: true })).status, 404);
    assert.equal((await viewer.call("PUT", `${base}/votes/${"a".repeat(24)}`, { on: true })).status, 404);
    const other = (await owner.call("POST", `${base}/suggestions`, { text: "Naggar" })).body.suggestions.find((s) => s.text === "Naggar");
    assert.equal((await viewer.call("DELETE", `${base}/suggestions/${other.id}`)).status, 403);
    assert.equal((await editor.call("DELETE", `${base}/suggestions/${other.id}`)).status, 200);
});

const connect = (client, origin) =>
    new Promise((resolve) => {
        const socket = io(h.base, { extraHeaders: { cookie: client.cookie(), ...(origin && { origin }) }, transports: ["websocket"], reconnection: false });
        socket.on("connect", () => resolve(socket));
        socket.on("connect_error", () => resolve(null));
    });
const join = (socket) => socket.timeout(2000).emitWithAck("join", trip.id);
const next = (socket, ms = 600) =>
    new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), ms);
        socket.once("trip:changed", (m) => (clearTimeout(timer), resolve(m)));
    });

test("members hear about changes; strangers, other sites and removed members do not", async (t) => {
    if (h.skip(t)) return;
    assert.equal(await connect(editor, "https://evil.example"), null);
    const listener = await connect(editor);
    const stranger = await connect(outsider);
    assert.equal(await join(listener), true);
    assert.equal(await join(stranger), false);

    const [heard, leaked] = await Promise.all([next(listener), next(stranger), owner.call("PATCH", base, { title: "Renamed" })]);
    assert.deepEqual(heard, { tripId: trip.id });
    assert.equal(leaked, null);
    const [quiet] = await Promise.all([next(listener), viewer.call("POST", `${base}/days/${trip.days[0].id}/activities`, { title: "No" })]);
    assert.equal(quiet, null, "a refused change is not announced");

    await owner.call("DELETE", `${base}/members/${editor.user.id}`);
    const [gone] = await Promise.all([next(listener), owner.call("PATCH", base, { title: "Again" })]);
    assert.equal(gone, null);
    assert.equal((await editor.call("GET", base)).status, 404);
    assert.equal((await owner.call("GET", `${base}/members`)).body.votes && Object.keys((await owner.call("GET", `${base}/members`)).body.votes).length, 1, "their votes went with them");
    listener.close();
    stranger.close();
});

test("leaving, and deleting the trip, clean up", async (t) => {
    if (h.skip(t)) return;
    assert.equal((await owner.call("DELETE", `${base}/members/${owner.user.id}`)).status, 409);
    assert.equal((await viewer.call("DELETE", `${base}/members/${viewer.user.id}`)).body.left, true);
    assert.equal((await viewer.call("GET", base)).status, 404);
    await owner.call("POST", `${base}/invitations`, { username: "vik", role: "viewer" });
    await owner.call("DELETE", base);
    const models = require("../src/modules/trips/collab.models");
    for (const model of Object.values(models)) assert.equal(await model.countDocuments({ trip: trip.id }), 0);
});
