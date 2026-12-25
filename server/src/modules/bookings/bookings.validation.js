const Joi = require("joi");
const validate = require("../../middleware/validate");

const bookingSchema = Joi.object({
    booking: Joi.object({
        checkIn: Joi.string().required(),
        checkOut: Joi.string().required(),
        guests: Joi.number().integer().min(1).max(20).required(),
    }).required(),
});

module.exports = { bookingSchema, validateBooking: validate(bookingSchema) };
