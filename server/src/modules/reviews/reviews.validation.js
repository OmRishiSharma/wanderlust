const Joi = require("joi");
const validate = require("../../middleware/validate");

const reviewSchema = Joi.object({
    review: Joi.object({
        rating: Joi.number().integer().min(1).max(5).required(),
        comment: Joi.string().trim().min(3).max(1500).required(),
    }).required(),
});

module.exports = { reviewSchema, validateReview: validate(reviewSchema) };
