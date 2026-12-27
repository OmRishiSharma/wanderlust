const mongoose = require("mongoose");
const { currencyField, point } = require("../../utils/schemaTypes");

const destinationSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 120 },
        slug: { type: String, required: true, unique: true, lowercase: true, match: /^[a-z0-9]+(-[a-z0-9]+)*$/ },
        country: { type: String, required: true, trim: true },
        region: { type: String, trim: true },
        description: { type: String, required: true, trim: true, maxlength: 4000 },
        images: [{ _id: false, url: { type: String, required: true }, filename: String, credit: String, creditUrl: String }],
        geometry: point,
        attractions: [{ _id: false, name: { type: String, required: true }, note: String, geometry: point }],
        city: { type: String, trim: true, maxlength: 80 },
        travelTips: [{ type: String, trim: true, maxlength: 200 }],
        expenses: { stay: Number, food: Number, transport: Number, activities: Number }, // per person per day
        nearby: [{ _id: false, name: { type: String, required: true }, note: String, geometry: point }],
        rank: { type: Number, default: 100 }, // editorial order for "popular"
        tags: [{ type: String, trim: true, lowercase: true }],
        bestMonths: [{ type: Number, min: 1, max: 12 }],
        avgDailyCost: { type: Number, min: 0 },
        currency: currencyField,
        avgRating: { type: Number, default: 0, min: 0, max: 5 },
        reviewCount: { type: Number, default: 0, min: 0 },
    },
    { timestamps: true }
);

destinationSchema.index({ geometry: "2dsphere" }, { sparse: true });
destinationSchema.index({ country: 1, name: 1 });

module.exports = mongoose.model("Destination", destinationSchema);
