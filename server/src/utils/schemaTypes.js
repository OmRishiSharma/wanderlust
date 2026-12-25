// Field shapes shared by several Mongoose models.
const { SUPPORTED } = require("../services/currency");

const currencyField = { type: String, enum: SUPPORTED, default: "INR" };
const money = { amount: { type: Number, min: 0 }, currency: currencyField };
// GeoJSON point: [longitude, latitude]
const point = { type: { type: String, enum: ["Point"] }, coordinates: { type: [Number], default: undefined } };

module.exports = { currencyField, money, point };
