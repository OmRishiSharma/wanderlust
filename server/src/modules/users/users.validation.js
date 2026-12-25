const Joi = require("joi");
const validate = require("../../middleware/validate");

const profileSchema = Joi.object({
    displayName: Joi.string().trim().max(60).allow(""),
    bio: Joi.string().trim().max(500).allow(""),
    removeAvatar: Joi.any(),
});

module.exports = { profileSchema, validateProfile: validate(profileSchema) };
