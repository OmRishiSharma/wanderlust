const Joi = require("joi");
const validate = require("../../middleware/validate");
const { CATEGORIES, CURRENCIES, AMENITIES, MAX_IMAGES } = require("./listing.model");

const httpUrl = Joi.string().uri({ scheme: ["http", "https"] }).max(2000);
const imageIndex = Joi.number().integer().min(0).max(MAX_IMAGES - 1);

const listingSchema = Joi.object({
    listing: Joi.object({
        title: Joi.string().trim().min(3).max(120).required(),
        description: Joi.string().trim().min(10).max(4000).required(),
        location: Joi.string().trim().max(120).required(),
        country: Joi.string().trim().max(80).required(),
        price: Joi.number().min(0).max(10000000).required(),
        currency: Joi.string().valid(...CURRENCIES).default("INR"),
        category: Joi.string().valid(...CATEGORIES).default("Unique"),
        maxGuests: Joi.number().integer().min(1).max(20).default(4),
        amenities: Joi.array().items(Joi.string().valid(...AMENITIES)).single().max(AMENITIES.length).default([]),
        image: Joi.object({ url: httpUrl.allow("", null) }).default({}),
        // edit form: indexes of existing images to delete, and which existing image becomes the cover
        removeImages: Joi.array().items(imageIndex).single().default([]),
        coverIndex: imageIndex,
    }).required(),
});

module.exports = { listingSchema, validateListing: validate(listingSchema) };
