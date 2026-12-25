const Joi = require("joi");
const validate = require("../../middleware/validate");

const userUpdate = Joi.object({ role: Joi.string().valid("user", "admin"), suspended: Joi.boolean() }).or("role", "suspended");

// Must be a host the Content-Security-Policy lets the browser load.
const imageUrl = Joi.string()
    .trim()
    .max(600)
    .uri({ scheme: ["https"] })
    .pattern(/^https:\/\/(images\.unsplash\.com|plus\.unsplash\.com|res\.cloudinary\.com)\//)
    .messages({ "string.pattern.base": "Use an image link from images.unsplash.com or res.cloudinary.com." });

const spot = Joi.object({
    name: Joi.string().trim().min(2).max(100).required(),
    note: Joi.string().trim().max(200).allow("").default(""),
    lat: Joi.number().min(-90).max(90).required(),
    lng: Joi.number().min(-180).max(180).required(),
});
const amount = Joi.number().min(0).max(10000000).required();

const destination = Joi.object({
    city: Joi.string().trim().max(80).allow("").default(""),
    travelTips: Joi.array().items(Joi.string().trim().min(3).max(200)).max(15).default([]),
    expenses: Joi.object({ stay: amount, food: amount, transport: amount, activities: amount }).allow(null),
    nearby: Joi.array().items(spot).max(20).default([]),
    name: Joi.string().trim().min(2).max(80).required(),
    country: Joi.string().trim().min(2).max(80).required(),
    region: Joi.string().trim().max(60).allow("").default(""),
    description: Joi.string().trim().min(10).max(4000).required(),
    images: Joi.array().items(imageUrl).min(1).max(12).required(),
    tags: Joi.array().items(Joi.string().trim().lowercase().max(30)).max(10).unique().default([]),
    bestMonths: Joi.array().items(Joi.number().integer().min(1).max(12)).unique().default([]),
    avgDailyCost: Joi.number().min(0).max(10000000).required(),
    lat: Joi.number().min(-90).max(90).required(),
    lng: Joi.number().min(-180).max(180).required(),
    attractions: Joi.array().items(spot).max(30).default([]),
});

module.exports = { validateUserUpdate: validate(userUpdate), validateDestination: validate(destination) };
