// Core Web Vitals as daily counts: how many page loads were good, needed work or were poor.
// Nothing about the visitor is stored.
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    day: { type: String, required: true },
    metric: { type: String, required: true },
    page: { type: String, required: true },
    good: { type: Number, default: 0 },
    needs: { type: Number, default: 0 },
    poor: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now, expires: 90 * 24 * 60 * 60 },
});
schema.index({ day: 1, metric: 1, page: 1 }, { unique: true });

module.exports = mongoose.model("WebVital", schema);
