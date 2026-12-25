const Joi = require("joi");
const validate = require("../../middleware/validate");

const password = Joi.string().min(8).max(128).required();

const signupSchema = Joi.object({
    username: Joi.string()
        .trim()
        .pattern(/^[A-Za-z0-9_.-]+$/)
        .min(3)
        .max(30)
        .required()
        .messages({ "string.pattern.base": "Username may only contain letters, numbers, dots, dashes and underscores." }),
    email: Joi.string().trim().email().max(120).required(),
    password,
    next: Joi.string().max(500).allow(""),
});
const loginSchema = Joi.object({
    username: Joi.string().trim().max(120).required(),
    password: Joi.string().max(128).required(),
    remember: Joi.boolean().default(true),
});
const forgotSchema = Joi.object({ email: Joi.string().trim().email().max(120).required() });
const resetSchema = Joi.object({ password });

module.exports = {
    signupSchema,
    loginSchema,
    forgotSchema,
    resetSchema,
    validateSignup: validate(signupSchema),
    validateLogin: validate(loginSchema),
    validateForgot: validate(forgotSchema),
    validateReset: validate(resetSchema),
};
