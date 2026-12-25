// Trips and their day-by-day itineraries. Every lookup is scoped to the owner: another
// person's trip is indistinguishable from one that doesn't exist. No AI is involved.
const crypto = require("crypto");
const Trip = require("./trip.model");
const ItineraryDay = require("../itinerary/itineraryDay.model");
const Expense = require("../expenses/expense.model");
const Receipt = require("../expenses/receipt.model");
const Destination = require("../destinations/destination.model");
const { findFor, roleOf, onTrip } = require("./access");
const { removeForTrips } = require("./members.service");
const realtime = require("../../realtime");
const currency = require("../../services/currency");
const routing = require("../tools/routing");
const ExpressError = require("../../utils/ExpressError");
const { escapeRegex } = require("../listings/search");
const { MAX_DAYS } = require("./trips.validation");

const DAY = 86400000;
const MAX_TRIPS = 200;
const MAX_ACTIVITIES = 30; // per day

const toDate = (iso) => {
    const d = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) throw new ExpressError(400, "That date does not exist.");
    return d;
};
const iso = (d) => d.toISOString().slice(0, 10);
const dayCount = (start, end) => Math.round((end - start) / DAY) + 1;

function assertRange(start, end) {
    if (end < start) throw new ExpressError(400, "A trip cannot end before it starts.");
    if (dayCount(start, end) > MAX_DAYS) throw new ExpressError(400, `A trip can be at most ${MAX_DAYS} days.`);
}


const daysOf = (tripId) => ItineraryDay.find({ trip: tripId }).sort({ date: 1 });

// A catalogue destination when the name matches one; any other place is kept as typed.
async function placeFields(name) {
    const match = await Destination.findOne({ name: new RegExp(`^${escapeRegex(name)}$`, "i") }).select("name");
    return { place: match ? match.name : name, destinations: match ? [match._id] : [] };
}

// ---- views --------------------------------------------------------------------------------------

const toActivity = (a) => ({
    id: String(a._id),
    title: a.title,
    type: a.type,
    startTime: a.startTime || "",
    durationMinutes: a.durationMinutes ?? null,
    notes: a.notes || "",
    cost: a.cost?.amount ?? null,
    currency: a.cost?.currency || "INR",
    placeName: a.place?.name || "",
    coordinates: a.place?.geometry?.coordinates?.length ? [...a.place.geometry.coordinates] : null,
});

// Activity costs are for the whole group; totals are in the trip's budget currency.
function costsOf(trip, days) {
    const code = trip.budget?.currency || "INR";
    const perDay = days.map((d) =>
        Math.round(d.activities.reduce((sum, a) => sum + (a.cost?.amount ? currency.convert(a.cost.amount, a.cost.currency || code, code) : 0), 0))
    );
    const total = perDay.reduce((a, b) => a + b, 0);
    const budget = trip.budget?.amount ?? null;
    return { currency: code, ratesUpdatedAt: currency.state.updatedAt, perDay, total, budget, remaining: budget === null ? null : budget - total, perTraveller: Math.round(total / (trip.travellers || 1)) };
}

const summary = (trip, days) => ({
    id: String(trip._id),
    title: trip.title,
    destination: trip.place || "",
    startDate: iso(trip.startDate),
    endDate: iso(trip.endDate),
    dayCount: dayCount(trip.startDate, trip.endDate),
    travellers: trip.travellers,
    activityCount: days.reduce((n, d) => n + d.activities.length, 0),
    cost: costsOf(trip, days),
    shared: Boolean(trip.shareToken),
});

async function view(trip) {
    await currency.ensureRates();
    const [days, destination] = await Promise.all([
        daysOf(trip._id).lean(),
        trip.destinations.length ? Destination.findById(trip.destinations[0]).lean() : null,
    ]);
    const p = trip.preferences || {};
    return {
        ...summary(trip, days),
        description: trip.description || "",
        preferences: { travelStyle: p.travelStyle || "", pace: p.pace || "", interests: [...(p.interests || [])] },
        role: trip.$locals?.role || "owner",
        // the public link is the owner's to hand out
        shareToken: (trip.$locals?.role || "owner") === "owner" ? trip.shareToken || null : null,
        // lets the planner offer the destination's sights as ready-made activities
        guide: destination && {
            slug: destination.slug,
            name: destination.name,
            coordinates: destination.geometry?.coordinates || null,
            attractions: destination.attractions.map((a) => ({ name: a.name, coordinates: a.geometry?.coordinates || null })),
        },
        days: days.map((d, i) => ({ id: String(d._id), number: i + 1, date: iso(d.date), title: d.title || "", activities: d.activities.map(toActivity) })),
    };
}

async function list(userId) {
    await currency.ensureRates();
    const trips = await Trip.find(onTrip(userId)).sort({ startDate: -1, _id: -1 }).limit(MAX_TRIPS).lean();
    const days = await ItineraryDay.find({ trip: { $in: trips.map((t) => t._id) } }).lean();
    return trips.map((t) => ({ ...summary(t, days.filter((d) => String(d.trip) === String(t._id)).sort((a, b) => a.date - b.date)), role: roleOf({ ...t, collaborators: t.collaborators || [] }, userId) }));
}

// ---- trips --------------------------------------------------------------------------------------

const blankDays = (tripId, start, from, to) =>
    Array.from({ length: to - from }, (_, i) => ({ trip: tripId, date: new Date(start.getTime() + (from + i) * DAY), activities: [] }));

async function assertRoom(userId) {
    if ((await Trip.countDocuments({ owner: userId })) >= MAX_TRIPS) throw new ExpressError(409, `You can keep up to ${MAX_TRIPS} trips.`);
}

async function create(userId, data) {
    await assertRoom(userId);
    const startDate = toDate(data.startDate);
    const endDate = toDate(data.endDate);
    assertRange(startDate, endDate);
    const trip = await Trip.create({
        owner: userId,
        title: data.title,
        ...(await placeFields(data.destination)),
        startDate,
        endDate,
        travellers: data.travellers,
        budget: { amount: data.budget === "" || data.budget === null ? undefined : data.budget, currency: data.currency },
        description: data.description,
        preferences: cleanPreferences(data.preferences),
    });
    await ItineraryDay.insertMany(blankDays(trip._id, startDate, 0, dayCount(startDate, endDate)));
    return view(trip);
}

const cleanPreferences = (p = {}) => ({ travelStyle: p.travelStyle || undefined, pace: p.pace || undefined, interests: p.interests || [] });

// Days are kept in order and re-dated, so moving a trip keeps its plan.
async function redate(trip, start, end, removeExtraDays) {
    const days = await daysOf(trip._id);
    const count = dayCount(start, end);
    const extra = days.slice(count);
    const planned = extra.reduce((n, d) => n + d.activities.length, 0);
    if (planned && !removeExtraDays) {
        throw new ExpressError(409, `The shorter trip would delete ${planned} planned activit${planned === 1 ? "y" : "ies"}. Move them first, or confirm.`);
    }
    await ItineraryDay.deleteMany({ _id: { $in: extra.map((d) => d._id) } });
    const kept = days.slice(0, count);
    // two passes, so a date is never held by two days at once (unique index)
    const move = (offset) =>
        kept.length &&
        ItineraryDay.bulkWrite(kept.map((d, i) => ({ updateOne: { filter: { _id: d._id }, update: { date: new Date(offset + i * DAY) } } })));
    await move(Date.UTC(2200, 0, 1));
    await move(start.getTime());
    if (count > kept.length) await ItineraryDay.insertMany(blankDays(trip._id, start, kept.length, count));
}

async function update(tripId, userId, data) {
    const trip = await findFor(tripId, userId, "owner");
    const start = data.startDate ? toDate(data.startDate) : trip.startDate;
    const end = data.endDate ? toDate(data.endDate) : trip.endDate;
    assertRange(start, end);
    if (iso(start) !== iso(trip.startDate) || iso(end) !== iso(trip.endDate)) await redate(trip, start, end, data.removeExtraDays);

    for (const key of ["title", "travellers", "description"]) if (data[key] !== undefined) trip[key] = data[key];
    if (data.destination !== undefined) Object.assign(trip, await placeFields(data.destination));
    if (data.budget !== undefined) trip.budget.amount = data.budget === "" || data.budget === null ? undefined : data.budget;
    if (data.currency) trip.budget.currency = data.currency;
    if (data.preferences) trip.preferences = cleanPreferences(data.preferences);
    trip.startDate = start;
    trip.endDate = end;
    await trip.save();
    return view(trip);
}

async function removeAll(tripIds) {
    await Promise.all([
        ItineraryDay.deleteMany({ trip: { $in: tripIds } }),
        Expense.deleteMany({ trip: { $in: tripIds } }),
        Receipt.deleteMany({ trip: { $in: tripIds } }),
        removeForTrips(tripIds),
        Trip.deleteMany({ _id: { $in: tripIds } }),
    ]);
}

async function remove(tripId, userId) {
    await removeAll([(await findFor(tripId, userId, "owner"))._id]);
}

async function duplicate(tripId, userId) {
    await assertRoom(userId);
    const source = await findFor(tripId, userId, "viewer");
    const { _id, createdAt, updatedAt, shareToken, ...fields } = source.toObject();
    const copy = await Trip.create({ ...fields, title: `Copy of ${source.title}`.slice(0, 120), status: "planning", visibility: "private", collaborators: [], owner: userId, people: (fields.people || []).map((p) => ({ name: p.name })) });
    const days = await daysOf(source._id).lean();
    await ItineraryDay.insertMany(
        days.map((d) => ({ trip: copy._id, date: d.date, title: d.title, activities: d.activities.map(({ _id: ignored, ...a }) => a) }))
    );
    return view(copy);
}

// ---- days and activities ------------------------------------------------------------------------

async function findDay(tripId, dayId) {
    const day = await ItineraryDay.findOne({ _id: dayId, trip: tripId });
    if (!day) throw new ExpressError(404, "That day does not exist.");
    return day;
}

async function findActivity(tripId, activityId) {
    const day = await ItineraryDay.findOne({ trip: tripId, "activities._id": activityId });
    if (!day) throw new ExpressError(404, "That activity does not exist.");
    return { day, activity: day.activities.id(activityId) };
}

// Only the fields that were sent are changed; an empty value clears one.
function applyActivity(activity, data) {
    const blank = (v) => (v === "" || v === null ? undefined : v);
    for (const key of ["title", "type", "startTime", "durationMinutes", "notes"]) if (key in data) activity[key] = blank(data[key]);
    if ("cost" in data) activity.cost.amount = blank(data.cost);
    if (data.currency) activity.cost.currency = data.currency;
    if ("placeName" in data) activity.place.name = blank(data.placeName);
    if ("lat" in data) {
        activity.place.geometry =
            blank(data.lat) === undefined || blank(data.lng) === undefined ? undefined : { type: "Point", coordinates: [data.lng, data.lat] };
    }
}

async function renameDay(tripId, dayId, userId, { title }) {
    const trip = await findFor(tripId, userId, "editor");
    const day = await findDay(trip._id, dayId);
    day.title = title || undefined;
    await day.save();
    return view(trip);
}

async function addActivity(tripId, dayId, userId, data) {
    const trip = await findFor(tripId, userId, "editor");
    const day = await findDay(trip._id, dayId);
    if (day.activities.length >= MAX_ACTIVITIES) throw new ExpressError(409, `A day can hold up to ${MAX_ACTIVITIES} activities.`);
    day.activities.push({ title: data.title });
    applyActivity(day.activities[day.activities.length - 1], { currency: trip.budget?.currency, ...data });
    await day.save();
    return view(trip);
}

async function updateActivity(tripId, activityId, userId, data) {
    const trip = await findFor(tripId, userId, "editor");
    const { day, activity } = await findActivity(trip._id, activityId);
    applyActivity(activity, data);
    await day.save();
    return view(trip);
}

async function removeActivity(tripId, activityId, userId) {
    const trip = await findFor(tripId, userId, "editor");
    const { day, activity } = await findActivity(trip._id, activityId);
    activity.deleteOne();
    await day.save();
    return view(trip);
}

// Reorders within a day or moves to another day of the same trip.
async function moveActivity(tripId, activityId, userId, { dayId, index }) {
    const trip = await findFor(tripId, userId, "editor");
    const { day: from, activity } = await findActivity(trip._id, activityId);
    const to = String(from._id) === dayId ? from : await findDay(trip._id, dayId);
    if (to !== from && to.activities.length >= MAX_ACTIVITIES) throw new ExpressError(409, `A day can hold up to ${MAX_ACTIVITIES} activities.`);
    const moved = activity.toObject();
    activity.deleteOne();
    to.activities.splice(Math.min(index, to.activities.length), 0, moved);
    // save the destination first: a failure in between duplicates rather than loses the activity
    await to.save();
    if (to !== from) await from.save();
    return view(trip);
}

// Puts a day's activities in the given order; the ids must be exactly the day's own.
async function reorderDay(tripId, dayId, userId, { activityIds }) {
    const trip = await findFor(tripId, userId, "editor");
    const day = await findDay(trip._id, dayId);
    const byId = new Map(day.activities.map((a) => [String(a._id), a.toObject()]));
    if (activityIds.length !== byId.size || !activityIds.every((id) => byId.has(id))) {
        throw new ExpressError(409, "This day has changed. Look at the route again.");
    }
    day.activities = activityIds.map((id) => byId.get(id));
    await day.save();
    return view(trip);
}

// The route through a day's located activities in their current order, and a quicker order
// if there is one. Activities without a location keep their place in the list.
async function dayRoute(tripId, dayId, userId, mode) {
    const trip = await findFor(tripId, userId, "viewer");
    const day = await findDay(trip._id, dayId);
    const activities = day.activities.map(toActivity);
    const stops = activities.filter((a) => a.coordinates);
    if (stops.length < 2) throw new ExpressError(422, "Give at least two activities on this day a location to see the route.");
    if (stops.length > routing.MAX_STOPS) throw new ExpressError(422, `Routes can cover up to ${routing.MAX_STOPS} places in a day.`);

    const points = stops.map((a) => a.coordinates);
    const current = await routing.route(points, mode);
    let suggestion = null;
    if (stops.length > 2) {
        const matrix = await routing.durations(points, mode);
        const order = routing.bestOrder(matrix);
        const saved = Math.round((routing.timeOf(points.map((_, i) => i), matrix) - routing.timeOf(order, matrix)) / 60);
        if (saved >= 5) {
            const queue = order.map((i) => stops[i]);
            const all = activities.map((a) => (a.coordinates ? queue.shift() : a));
            suggestion = { savedMin: saved, activityIds: all.map((a) => a.id), titles: order.map((i) => stops[i].title) };
        }
    }
    return { ...current, mode, stops: stops.map((a) => ({ id: a.id, title: a.title })), skipped: activities.length - stops.length, suggestion };
}

// ---- whole plans (used by WanderAI after the traveller confirms) ---------------------------------

const fromPlan = (day, a, code) => {
    day.activities.push({ title: a.title });
    applyActivity(day.activities[day.activities.length - 1], {
        type: a.type,
        startTime: a.startTime,
        durationMinutes: a.durationMinutes,
        notes: a.notes,
        cost: a.cost,
        currency: code,
        placeName: a.placeName,
        lat: a.coordinates?.[1] ?? null,
        lng: a.coordinates?.[0] ?? null,
    });
};

async function createWithPlan(userId, data, plan) {
    const { id } = await create(userId, data);
    const days = await daysOf(id);
    for (const [i, day] of days.entries()) {
        day.title = plan[i]?.title || undefined;
        for (const a of (plan[i]?.activities || []).slice(0, MAX_ACTIVITIES)) fromPlan(day, a, data.currency);
        await day.save();
    }
    return view(await findFor(id, userId, "owner"));
}

// Changes when anything on the listed days changes.
const fingerprint = (days, numbers) =>
    crypto
        .createHash("sha256")
        .update(JSON.stringify(days.filter((d) => numbers.includes(d.number)).map((d) => [d.id, d.title, d.activities])))
        .digest("hex");

// Replaces the listed days. An activity named by keepId keeps everything it had (notes,
// cost, location); only its place in the day and, if given, its start time change.
async function replaceDays(tripId, userId, changes, code) {
    const trip = await findFor(tripId, userId, "editor");
    const days = await daysOf(trip._id);
    for (const change of changes) {
        const day = days[change.number - 1];
        if (!day) continue;
        const existing = new Map(day.activities.map((a) => [String(a._id), a.toObject()]));
        day.activities = [];
        for (const a of change.activities.slice(0, MAX_ACTIVITIES)) {
            const kept = existing.get(a.keepId);
            if (kept) {
                existing.delete(a.keepId);
                day.activities.push({ ...kept, startTime: a.startTime || kept.startTime });
            } else fromPlan(day, a, code);
        }
        if (change.title) day.title = change.title;
        await day.save();
    }
    realtime.notify(trip._id); // also reached from the assistant, not only the trip routes
    return view(trip);
}

// ---- sharing ------------------------------------------------------------------------------------

async function share(tripId, userId) {
    const trip = await findFor(tripId, userId, "owner");
    if (!trip.shareToken) {
        trip.shareToken = crypto.randomBytes(24).toString("hex"); // unguessable; removing it revokes the link
        trip.visibility = "unlisted";
        await trip.save();
    }
    return { token: trip.shareToken };
}

async function unshare(tripId, userId) {
    const trip = await findFor(tripId, userId, "owner");
    trip.shareToken = undefined;
    trip.visibility = "private";
    await trip.save();
}

// What anyone with the link may see: the plan, never notes, costs, budget or who made it.
async function shared(token) {
    const trip = await Trip.findOne({ shareToken: token }).lean();
    if (!trip) throw new ExpressError(404, "This shared itinerary is no longer available.");
    const days = await daysOf(trip._id).lean();
    return {
        title: trip.title,
        destination: trip.place || "",
        startDate: iso(trip.startDate),
        endDate: iso(trip.endDate),
        travellers: trip.travellers,
        days: days.map((d, i) => ({
            number: i + 1,
            date: iso(d.date),
            title: d.title || "",
            activities: d.activities.map((a) => {
                const { notes, cost, currency: code, ...safe } = toActivity(a);
                return safe;
            }),
        })),
    };
}

module.exports = { createWithPlan, reorderDay, dayRoute, replaceDays, fingerprint, list, view, create, update, remove, removeAll, duplicate, renameDay, addActivity, updateActivity, removeActivity, moveActivity, share, unshare, shared };
