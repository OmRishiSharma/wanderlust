const Joi = require("joi");
const validate = require("../../middleware/validate");
const OPTIONS = require("../users/preferences");
const { SUPPORTED } = require("../../services/currency");
const ItineraryDay = require("../itinerary/itineraryDay.model");

const MAX_DAYS = 30;
const day = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).messages({ "string.pattern.base": "{{#label}} must be a date." });
const amount = Joi.number().min(0).max(1000000000).allow(null, "");
const currency = Joi.string().valid(...SUPPORTED);

const tripFields = {
    title: Joi.string().trim().min(2).max(120),
    destination: Joi.string().trim().min(2).max(80), // a catalogue name or any other place
    startDate: day,
    endDate: day,
    travellers: Joi.number().integer().min(1).max(50),
    budget: amount,
    currency,
    description: Joi.string().trim().max(2000).allow(""),
    preferences: Joi.object({
        travelStyle: Joi.string().valid(...OPTIONS.travelStyle, ""),
        pace: Joi.string().valid(...OPTIONS.pace, ""),
        interests: Joi.array().items(Joi.string().valid(...OPTIONS.interests)).unique(),
    }),
};
const createTrip = Joi.object({
    ...tripFields,
    title: tripFields.title.required(),
    destination: tripFields.destination.required(),
    startDate: day.required(),
    endDate: day.required(),
    travellers: tripFields.travellers.default(1),
    currency: currency.default("INR"),
});
// removeExtraDays: confirms that shortening a trip may delete planned activities.
const updateTrip = Joi.object({ ...tripFields, removeExtraDays: Joi.boolean() }).min(1);

const time = Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/).allow("").messages({ "string.pattern.base": "Time must look like 09:30." });
const activityFields = {
    title: Joi.string().trim().min(1).max(160),
    type: Joi.string().valid(...ItineraryDay.ACTIVITY_TYPES),
    startTime: time,
    durationMinutes: Joi.number().integer().min(0).max(1440).allow(null, ""),
    notes: Joi.string().trim().max(1000).allow(""),
    cost: amount,
    currency,
    placeName: Joi.string().trim().max(160).allow(""),
    lat: Joi.number().min(-90).max(90).allow(null, ""),
    lng: Joi.number().min(-180).max(180).allow(null, ""),
};

module.exports = {
    MAX_DAYS,
    validateTrip: validate(createTrip),
    validateTripUpdate: validate(updateTrip),
    validateActivity: validate(Joi.object({ ...activityFields, title: activityFields.title.required() }).and("lat", "lng")),
    validateActivityUpdate: validate(Joi.object(activityFields).and("lat", "lng").min(1)),
    validateOrder: validate(Joi.object({ activityIds: Joi.array().items(Joi.string().hex().length(24)).min(1).max(30).unique().required() })),
    validateDay: validate(Joi.object({ title: Joi.string().trim().max(120).allow("").required() })),
    validatePosition: validate(Joi.object({ dayId: Joi.string().hex().length(24).required(), index: Joi.number().integer().min(0).max(100).required() })),
};
