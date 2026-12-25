// The shape of a reply: what the model is asked for (JSON Schema) and what is accepted (Joi).
// Model output is untrusted input, so it is validated like any request body.
const Joi = require("joi");
const { MAX_DAYS } = require("../trips/trips.validation");
const { ACTIVITY_TYPES } = require("../itinerary/itineraryDay.model");

const KINDS = ["answer", "suggestions", "plan", "changes", "packing", "budget", "comparison"];

const s = (description) => ({ type: "string", ...(description && { description }) });
// Gemini rejects nested length limits as too complex (HTTP 400), so they are only hints
// here; the Joi shapes below enforce the real limits.
const list = (items, max) => ({ type: "array", items, description: `at most ${max} entries` });
const obj = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required });

const activity = obj(
    {
        title: s(),
        type: { type: "string", enum: ACTIVITY_TYPES },
        startTime: s("24-hour HH:mm, or empty"),
        durationMinutes: { type: "integer" },
        cost: { type: "number", description: "estimate for the whole group" },
        notes: s("one short practical tip, or empty"),
        placeName: s("real place name, or empty"),
        keepId: s("changes only: id of an existing activity to keep"),
    },
    ["title", "type"]
);
const day = obj({ number: { type: "integer" }, title: s(), activities: list(activity, 8) });

const RESPONSE_SCHEMA = obj(
    {
        kind: { type: "string", enum: KINDS },
        reply: s("what to say to the traveller, plain text, under 120 words"),
        suggestions: list(obj({ name: s(), country: s(), why: s() }), 6),
        plan: obj({ title: s(), destination: s(), days: list(day, MAX_DAYS) }),
        changes: obj({ days: list(day, MAX_DAYS) }),
        packing: list(obj({ category: s(), items: list(s(), 15) }), 8),
        budget: obj({ items: list(obj({ category: s(), amount: { type: "number" }, note: s() }, ["category", "amount"]), 10) }),
        comparison: obj({ places: list(s(), 4), rows: list(obj({ aspect: s(), values: list(s(), 4) }), 8), verdict: s() }),
    },
    ["kind", "reply"]
);

const text = (max) => Joi.string().trim().max(max).truncate();
const optional = (max) => text(max).allow("").default("");
const number = (max) => Joi.number().min(0).max(max).allow(null).default(null).failover(null);

const activityShape = Joi.object({
    title: text(160).required(),
    type: Joi.string().valid(...ACTIVITY_TYPES).default("other").failover("other"),
    startTime: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/).allow("").default("").failover(""),
    durationMinutes: number(1440),
    cost: number(10_000_000),
    notes: optional(500),
    placeName: optional(160),
    keepId: optional(40),
});
const days = Joi.array()
    .items(Joi.object({ number: Joi.number().integer().min(1).max(MAX_DAYS).required(), title: optional(120), activities: Joi.array().items(activityShape).max(12).required() }))
    .min(1)
    .max(MAX_DAYS)
    .unique("number")
    .required();

const BLOCKS = {
    suggestions: Joi.array().items(Joi.object({ name: text(80).required(), country: optional(80), why: optional(300) })).min(1).max(8),
    plan: Joi.object({ title: text(120).min(2).required(), destination: text(80).min(2).required(), days }),
    changes: Joi.object({ days }),
    packing: Joi.array().items(Joi.object({ category: text(60).required(), items: Joi.array().items(text(120)).min(1).max(25).required() })).min(1).max(12),
    budget: Joi.object({ items: Joi.array().items(Joi.object({ category: text(60).required(), amount: Joi.number().min(0).max(100_000_000).required(), note: optional(200) })).min(1).max(15).required() }),
    comparison: Joi.object({
        places: Joi.array().items(text(80)).min(2).max(4).required(),
        rows: Joi.array().items(Joi.object({ aspect: text(60).required(), values: Joi.array().items(text(300).allow("")).max(4).required() })).min(1).max(12).required(),
        verdict: optional(600),
    }),
};

// -> { reply, data: null | { kind, [kind]: block } }. Throws when the reply is unusable.
function parseReply(raw) {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    const head = Joi.attempt(value, Joi.object({ kind: Joi.string().valid(...KINDS).required(), reply: text(3000).required() }).unknown());
    if (head.kind === "answer") return { reply: head.reply, data: null };
    const block = Joi.attempt(value[head.kind], BLOCKS[head.kind].required(), { stripUnknown: true });
    return { reply: head.reply, data: { kind: head.kind, [head.kind]: block } };
}

module.exports = { RESPONSE_SCHEMA, parseReply, KINDS };
