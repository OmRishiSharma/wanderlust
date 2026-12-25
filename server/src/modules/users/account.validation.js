const Joi = require("joi");
const validate = require("../../middleware/validate");
const OPTIONS = require("./preferences");

const text = (max) => Joi.string().trim().max(max).allow("");
const choice = (key) => Joi.string().valid(...OPTIONS[key], "");
const password = Joi.string().min(8).max(128).required();
const current = Joi.string().max(128).required();

// Unknown keys (role, emailVerified, ...) are stripped by validate(), so they can never be set here.
const profile = Joi.object({
    displayName: text(60),
    bio: text(500),
    homeCity: text(60),
    homeCountry: text(60),
    phone: Joi.string().trim().max(20).pattern(/^[+0-9 ()-]*$/).allow("").messages({ "string.pattern.base": "Phone may only contain digits, spaces, +, - and brackets." }),
    preferences: Joi.object({
        travelStyle: choice("travelStyle"),
        interests: Joi.array().items(Joi.string().valid(...OPTIONS.interests)).unique().max(OPTIONS.interests.length),
        pace: choice("pace"),
        budgetLevel: choice("budgetLevel"),
        dailyBudget: Joi.number().integer().min(0).max(10000000).allow(null, ""),
        currency: choice("currency"),
        preferredDestinations: Joi.array().items(Joi.string().pattern(/^[a-z0-9-]{1,80}$/)).unique().max(20),
    }),
});

module.exports = {
    validateProfileData: validate(profile),
    validatePasswordChange: validate(Joi.object({ currentPassword: current, newPassword: password })),
    validateEmailChange: validate(Joi.object({ email: Joi.string().trim().lowercase().email().max(120).required(), password: current })),
    validateDelete: validate(Joi.object({ password: Joi.string().max(128).allow(""), confirm: Joi.string().max(30).allow("") })),
};
