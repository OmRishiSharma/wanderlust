// WanderAI. The model only ever returns a proposal; saving or applying it is a separate,
// deliberate request that goes through the trips service like any other edit.
const mongoose = require("mongoose");
const Conversation = require("./conversation.model");
const Destination = require("../destinations/destination.model");
const User = require("../users/user.model");
const trips = require("../trips/trips.service");
const { findFor } = require("../trips/access");
const currency = require("../../services/currency");
const config = require("../../config");
const ExpressError = require("../../utils/ExpressError");
const gemini = require("./gemini");
const usage = require("./usage");
const { RESPONSE_SCHEMA, parseReply } = require("./schema");
const { PROMPT_VERSION, SYSTEM, contextBlock } = require("./prompts");
const { basicReply } = require("./fallback");

const MAX_CONVERSATIONS = 50;
const MAX_MESSAGES = 100;
const HISTORY = 8;

const toMessage = (m) => ({
    id: String(m._id),
    role: m.role,
    text: m.text,
    data: m.data || null,
    source: m.source || null,
    savedTripId: m.savedTrip ? String(m.savedTrip) : null,
    createdAt: m.createdAt,
});
const toConversation = (c) => ({ id: String(c._id), title: c.title, tripId: c.trip ? String(c.trip) : null, messages: c.messages.map(toMessage) });

async function findOwn(id, userId) {
    const conversation = await Conversation.findOne({ _id: id, user: userId });
    if (!conversation) throw new ExpressError(404, "That conversation does not exist.");
    return conversation;
}

const status = async (userId) => ({ enabled: config.ai.enabled, remaining: await usage.remaining(userId), dailyLimit: config.ai.dailyRequests });

async function list(userId) {
    const rows = await Conversation.find({ user: userId }).sort({ updatedAt: -1 }).limit(MAX_CONVERSATIONS).select("title trip updatedAt").lean();
    return rows.map((c) => ({ id: String(c._id), title: c.title, tripId: c.trip ? String(c.trip) : null, updatedAt: c.updatedAt }));
}

async function create(userId) {
    if ((await Conversation.countDocuments({ user: userId })) >= MAX_CONVERSATIONS) {
        throw new ExpressError(409, `You can keep up to ${MAX_CONVERSATIONS} conversations. Delete one first.`);
    }
    return toConversation(await Conversation.create({ user: userId }));
}

const get = async (id, userId) => toConversation(await findOwn(id, userId));

async function remove(id, userId) {
    await (await findOwn(id, userId)).deleteOne();
}

// Usage counts stay: the site-wide daily limit is summed from them, so deleting an account
// must not give that allowance back.
const removeForUser = (userId) => Conversation.deleteMany({ user: userId });

// Recent turns, oldest first, starting with the traveller. The latest proposal is included
// so "make it cheaper" has something to work from.
function history(messages) {
    const recent = messages.slice(-HISTORY);
    while (recent.length && recent[0].role !== "user") recent.shift();
    const lastData = recent.map((m) => Boolean(m.data)).lastIndexOf(true);
    return recent.map((m, i) => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: i === lastData ? `${m.text}\n${JSON.stringify(m.data).slice(0, 6000)}` : m.text }],
    }));
}

async function askModel(userId, messages, context) {
    if (!(await usage.reserve(userId))) {
        return { notice: "You have reached today's AI limit." };
    }
    try {
        const { value, ...spent } = await gemini.generate(
            { system: `${SYSTEM}\n\n${contextBlock(context)}`, contents: history(messages), schema: RESPONSE_SCHEMA },
            parseReply
        );
        await usage.record(userId, spent);
        return { answer: value };
    } catch (e) {
        await usage.record(userId, { ...e, failed: true });
        return { notice: "The AI model is unavailable right now." };
    }
}

// Server-side facts and sums the model is not trusted with.
function enrich(data, { destinations, code, trip }) {
    if (!data) return null;
    const bySlugName = (name) => destinations.find((d) => d.name.toLowerCase() === String(name).toLowerCase());
    const locate = (place, days) => {
        for (const activity of days.flatMap((d) => d.activities)) {
            const sight = place?.attractions.find((a) => [activity.placeName, activity.title].some((n) => n.toLowerCase() === a.name.toLowerCase()));
            activity.coordinates = sight?.geometry?.coordinates ? [...sight.geometry.coordinates] : null;
        }
    };
    if (data.kind === "plan") {
        data.plan.days.sort((a, b) => a.number - b.number).forEach((d, i) => (d.number = i + 1));
        locate(bySlugName(data.plan.destination), data.plan.days);
        data.currency = code;
    }
    if (data.kind === "changes") {
        if (!trip) return null;
        data.changes.days = data.changes.days.filter((d) => d.number <= trip.days.length);
        if (!data.changes.days.length) return null;
        locate(bySlugName(trip.destination), data.changes.days);
        data.currency = code;
        data.tripId = trip.id;
        data.base = trips.fingerprint(trip.days, data.changes.days.map((d) => d.number));
    }
    if (data.kind === "budget") {
        const total = Math.round(data.budget.items.reduce((sum, i) => sum + i.amount, 0));
        data.budget.total = total;
        data.budget.perTraveller = Math.round(total / (trip?.travellers || 1));
        data.currency = code;
    }
    if (data.kind === "suggestions") for (const s of data.suggestions) s.slug = bySlugName(s.name)?.slug || null;
    return data;
}

async function send(conversationId, userId, { text, tripId }) {
    const conversation = await findOwn(conversationId, userId);
    if (conversation.messages.length >= MAX_MESSAGES) throw new ExpressError(409, "This conversation is full. Start a new one.");
    // The trip is looked up as this user's own; the model never chooses which record is read.
    const chosen = tripId === undefined ? conversation.trip : tripId || undefined;
    const trip = chosen ? await trips.view(await findFor(chosen, userId, "viewer")) : null;

    const [user, destinations] = await Promise.all([User.findById(userId).lean(), Destination.find().sort({ rank: 1, name: 1 }).lean(), currency.ensureRates()]);
    const preferences = user.preferences || {};
    const code = trip?.cost.currency || preferences.currency || "INR";
    const convert = (amount, from) => currency.convert(amount, from || code, code);

    conversation.messages.push({ role: "user", text });
    const context = { currency: code, preferences, catalogue: destinations, trip };
    const attempt = config.ai.enabled ? await askModel(userId, conversation.messages, context) : {};
    const answer = attempt.answer || basicReply(text, { destinations, trip, preferences, currency: code, convert });
    const reply = attempt.notice ? `${attempt.notice} ${answer.reply}` : answer.reply;

    conversation.messages.push({
        role: "assistant",
        text: reply.slice(0, 4000),
        data: enrich(answer.data, { destinations, code, trip }),
        source: attempt.answer ? "ai" : "basic",
        promptVersion: attempt.answer ? PROMPT_VERSION : undefined,
    });
    conversation.trip = chosen;
    if (conversation.messages.length === 2) conversation.title = text.slice(0, 80);
    await conversation.save();
    return { conversation: toConversation(conversation), remaining: await usage.remaining(userId) };
}

async function proposal(conversationId, messageId, userId, kind) {
    const conversation = await findOwn(conversationId, userId);
    const message = conversation.messages.id(messageId);
    if (!message?.data || message.data.kind !== kind) throw new ExpressError(404, "That suggestion does not exist.");
    if (message.savedTrip) throw new ExpressError(409, "This has already been saved.");
    return { conversation, message };
}

const mark = (conversation, message, savedTrip) =>
    Conversation.updateOne({ _id: conversation._id, "messages._id": message._id }, { $set: { "messages.$.savedTrip": savedTrip } });

// Reserves the proposal before writing, so a double click cannot use it twice; a failed
// write releases it again. `write` returns the saved trip.
async function once(conversation, message, write) {
    const { modifiedCount } = await Conversation.updateOne(
        { _id: conversation._id, messages: { $elemMatch: { _id: message._id, savedTrip: null } } },
        { $set: { "messages.$.savedTrip": new mongoose.Types.ObjectId() } }
    );
    if (!modifiedCount) throw new ExpressError(409, "This has already been saved.");
    try {
        const trip = await write();
        await mark(conversation, message, trip.id);
        return trip;
    } catch (e) {
        await mark(conversation, message, null);
        throw e;
    }
}

async function savePlan(conversationId, messageId, userId, { startDate, travellers, budget }) {
    const { conversation, message } = await proposal(conversationId, messageId, userId, "plan");
    const { plan, currency: code } = message.data;
    const end = new Date(`${startDate}T00:00:00Z`);
    if (Number.isNaN(end.getTime())) throw new ExpressError(400, "That date does not exist.");
    end.setUTCDate(end.getUTCDate() + plan.days.length - 1);
    const data = { title: plan.title, destination: plan.destination, startDate, endDate: end.toISOString().slice(0, 10), travellers, budget, currency: code };
    const trip = await once(conversation, message, () => trips.createWithPlan(userId, data, plan.days));
    await Conversation.updateOne({ _id: conversation._id }, { trip: trip.id }); // follow-ups are about this trip
    return trip;
}

async function applyChanges(conversationId, messageId, userId) {
    const { conversation, message } = await proposal(conversationId, messageId, userId, "changes");
    const { tripId, changes, base, currency: code } = message.data;
    const trip = await trips.view(await findFor(tripId, userId, "editor"));
    if (trips.fingerprint(trip.days, changes.days.map((d) => d.number)) !== base) {
        throw new ExpressError(409, "Those days have changed since this suggestion. Ask again to work from the current plan.");
    }
    return once(conversation, message, () => trips.replaceDays(tripId, userId, changes.days, code));
}

module.exports = { status, list, create, get, remove, removeForUser, send, savePlan, applyChanges };
