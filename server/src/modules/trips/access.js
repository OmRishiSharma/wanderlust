// Who may do what with a trip. The owner manages it, editors change the plan and the money,
// viewers look, suggest and vote. Someone who is not on the trip is told it does not exist.
const Trip = require("./trip.model");
const ExpressError = require("../../utils/ExpressError");

const LEVEL = { viewer: 1, editor: 2, owner: 3 };

function roleOf(trip, userId) {
    const id = String(userId);
    if (String(trip.owner) === id) return "owner";
    return trip.collaborators.find((c) => String(c.user) === id)?.role || null;
}

const onTrip = (userId) => ({ $or: [{ owner: userId }, { "collaborators.user": userId }] });

// Finds a trip for a signed-in user, or refuses. `need` is the least role that may go on.
async function findFor(tripId, userId, need) {
    if (!LEVEL[need]) throw new Error(`Unknown trip role: ${need}`); // a typo must not open access
    const trip = await Trip.findOne({ _id: tripId, ...onTrip(userId) });
    if (!trip) throw new ExpressError(404, "That trip does not exist.");
    const role = roleOf(trip, userId);
    if (LEVEL[role] < LEVEL[need]) {
        throw new ExpressError(403, need === "owner" ? "Only the trip's owner can do that." : "You can view this trip but not change it.");
    }
    trip.$locals.role = role;
    return trip;
}

module.exports = { findFor, roleOf, onTrip };
