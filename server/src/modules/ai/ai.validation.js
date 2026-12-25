const Joi = require("joi");
const validate = require("../../middleware/validate");

const id = Joi.string().hex().length(24).allow("", null);

module.exports = {
    validateMessage: validate(Joi.object({ text: Joi.string().trim().min(2).max(1000).required(), tripId: id })),
    validateSave: validate(
        Joi.object({
            startDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
            travellers: Joi.number().integer().min(1).max(50).default(1),
            budget: Joi.number().min(0).max(100_000_000).allow(null, ""),
        })
    ),
};
