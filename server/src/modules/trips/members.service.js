// Inviting people to a trip, their roles, and what they suggest and vote for.
const User = require("../users/user.model");
const Trip = require("./trip.model");
const ItineraryDay = require("../itinerary/itineraryDay.model");
const { Invitation, Suggestion, Vote } = require("./collab.models");
const { findFor } = require("./access");
const realtime = require("../../realtime");
const ExpressError = require("../../utils/ExpressError");

const MAX_MEMBERS = 10; // besides the owner
const MAX_SUGGESTIONS = 50;

const nameOf = (u) => (u ? u.displayName || u.username : "Former member");
const person = (u) => ({ id: String(u._id), username: u.username, name: nameOf(u), avatarUrl: u.avatar?.url || null });
const usersById = async (ids) => new Map((await User.find({ _id: { $in: ids } }).select("username displayName avatar").lean()).map((u) => [String(u._id), u]));

// Everything about who is on the trip and what they think.
async function overview(tripId, userId) {
    const trip = await findFor(tripId, userId, "viewer");
    const owner = trip.$locals.role === "owner";
    const [invitations, suggestions, votes] = await Promise.all([
        owner ? Invitation.find({ trip: trip._id }).sort({ createdAt: 1 }).lean() : [],
        Suggestion.find({ trip: trip._id }).sort({ createdAt: 1 }).lean(),
        Vote.find({ trip: trip._id }).lean(),
    ]);
    const users = await usersById([trip.owner, ...trip.collaborators.map((c) => c.user), ...invitations.map((i) => i.user), ...suggestions.map((s) => s.by)]);
    const tally = {};
    for (const v of votes) {
        const t = (tally[v.target] ||= { count: 0, voted: false });
        t.count++;
        if (String(v.user) === String(userId)) t.voted = true;
    }
    const member = (id, role) => users.has(String(id)) && { ...person(users.get(String(id))), role };
    return {
        role: trip.$locals.role,
        me: String(userId),
        members: [member(trip.owner, "owner"), ...trip.collaborators.map((c) => member(c.user, c.role))].filter(Boolean),
        invitations: invitations.filter((i) => users.has(String(i.user))).map((i) => ({ id: String(i._id), role: i.role, username: users.get(String(i.user)).username })),
        suggestions: suggestions
            .map((s) => ({ id: String(s._id), text: s.text, note: s.note || "", by: nameOf(users.get(String(s.by))), mine: String(s.by) === String(userId), ...(tally[s._id] || { count: 0, voted: false }) }))
            .sort((a, b) => b.count - a.count),
        votes: tally,
    };
}

async function invite(tripId, userId, { username, role }) {
    const trip = await findFor(tripId, userId, "owner");
    const user = await User.findOne({ username: new RegExp(`^${username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), suspended: { $ne: true } });
    if (!user) throw new ExpressError(404, "No traveller has that username.");
    if (String(user._id) === String(trip.owner) || trip.collaborators.some((c) => String(c.user) === String(user._id))) {
        throw new ExpressError(409, "They are already on this trip.");
    }
    const open = await Invitation.countDocuments({ trip: trip._id, user: { $ne: user._id } });
    if (trip.collaborators.length + open >= MAX_MEMBERS) throw new ExpressError(409, `A trip can have up to ${MAX_MEMBERS} invited people.`);
    await Invitation.updateOne({ trip: trip._id, user: user._id }, { invitedBy: userId, role }, { upsert: true });
    return overview(tripId, userId);
}

async function cancelInvitation(tripId, userId, invitationId) {
    const trip = await findFor(tripId, userId, "owner");
    await Invitation.deleteOne({ _id: invitationId, trip: trip._id });
    return overview(tripId, userId);
}

async function myInvitations(userId) {
    const rows = await Invitation.find({ user: userId }).sort({ createdAt: -1 }).populate("trip", "title place startDate endDate").populate("invitedBy", "username displayName").lean();
    return rows
        .filter((i) => i.trip)
        .map((i) => ({
            id: String(i._id),
            role: i.role,
            from: nameOf(i.invitedBy),
            title: i.trip.title,
            destination: i.trip.place || "",
            startDate: i.trip.startDate.toISOString().slice(0, 10),
            endDate: i.trip.endDate.toISOString().slice(0, 10),
        }));
}

// Joining also puts the newcomer (and the owner) on the list of people who share costs.
function addToPeople(trip, user) {
    if (trip.people.some((p) => String(p.user) === String(user._id)) || trip.people.length >= 20) return;
    const taken = new Set(trip.people.map((p) => p.name.toLowerCase()));
    const base = nameOf(user).slice(0, 36);
    let name = base;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    trip.people.push({ name, user: user._id });
}

async function accept(invitationId, userId) {
    const invitation = await Invitation.findOneAndDelete({ _id: invitationId, user: userId });
    if (!invitation) throw new ExpressError(404, "That invitation is no longer open.");
    const trip = await Trip.findById(invitation.trip);
    if (!trip) throw new ExpressError(404, "That trip does not exist.");
    if (!trip.collaborators.some((c) => String(c.user) === String(userId))) trip.collaborators.push({ user: userId, role: invitation.role });
    const users = await usersById([trip.owner, userId]);
    for (const id of [trip.owner, userId]) if (users.has(String(id))) addToPeople(trip, users.get(String(id)));
    await trip.save();
    realtime.notify(trip._id);
    return { tripId: String(trip._id) };
}

async function decline(invitationId, userId) {
    await Invitation.deleteOne({ _id: invitationId, user: userId });
}

async function setRole(tripId, userId, memberId, { role }) {
    const trip = await findFor(tripId, userId, "owner");
    const member = trip.collaborators.find((c) => String(c.user) === memberId);
    if (!member) throw new ExpressError(404, "They are not on this trip.");
    member.role = role;
    await trip.save();
    return overview(tripId, userId);
}

// The owner removes someone, or someone leaves. Their expenses stay in the record.
async function removeMember(tripId, userId, memberId) {
    const leaving = memberId === String(userId);
    const trip = await findFor(tripId, userId, leaving ? "viewer" : "owner");
    if (!trip.collaborators.some((c) => String(c.user) === memberId)) throw new ExpressError(leaving ? 409 : 404, leaving ? "The owner cannot leave the trip." : "They are not on this trip.");
    trip.collaborators = trip.collaborators.filter((c) => String(c.user) !== memberId);
    for (const p of trip.people) if (String(p.user) === memberId) p.user = undefined;
    await trip.save();
    await Vote.deleteMany({ trip: trip._id, user: memberId });
    realtime.kick(trip._id, memberId);
    return leaving ? { left: true } : overview(tripId, userId);
}

async function suggest(tripId, userId, { text, note }) {
    const trip = await findFor(tripId, userId, "viewer");
    if ((await Suggestion.countDocuments({ trip: trip._id })) >= MAX_SUGGESTIONS) throw new ExpressError(409, "This trip has plenty of suggestions already.");
    await Suggestion.create({ trip: trip._id, by: userId, text, note: note || undefined });
    return overview(tripId, userId);
}

async function removeSuggestion(tripId, userId, suggestionId) {
    const trip = await findFor(tripId, userId, "viewer");
    const found = await Suggestion.findOne({ _id: suggestionId, trip: trip._id });
    if (!found) throw new ExpressError(404, "That suggestion does not exist.");
    if (String(found.by) !== String(userId) && trip.$locals.role === "viewer") throw new ExpressError(403, "You can remove only your own suggestions.");
    await Promise.all([found.deleteOne(), Vote.deleteMany({ target: found._id })]);
    return overview(tripId, userId);
}

async function vote(tripId, userId, targetId, { on }) {
    const trip = await findFor(tripId, userId, "viewer");
    const exists = (await Suggestion.exists({ _id: targetId, trip: trip._id })) || (await ItineraryDay.exists({ trip: trip._id, "activities._id": targetId }));
    if (!exists) throw new ExpressError(404, "That is no longer on the trip.");
    const key = { target: targetId, user: userId };
    if (on) {
        await Vote.updateOne(key, { $setOnInsert: { ...key, trip: trip._id } }, { upsert: true }).catch((e) => {
            if (e.code !== 11000) throw e;
        });
    } else await Vote.deleteOne(key);
    return overview(tripId, userId);
}

const removeForTrips = (tripIds) =>
    Promise.all([Invitation, Suggestion, Vote].map((model) => model.deleteMany({ trip: { $in: tripIds } })));

const removeForUser = (userId) =>
    Promise.all([Invitation.deleteMany({ $or: [{ user: userId }, { invitedBy: userId }] }), Suggestion.deleteMany({ by: userId }), Vote.deleteMany({ user: userId })]);

module.exports = { overview, invite, cancelInvitation, myInvitations, accept, decline, setRole, removeMember, suggest, removeSuggestion, vote, removeForTrips, removeForUser };
