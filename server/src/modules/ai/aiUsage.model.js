// One row per traveller per UTC day: what was asked of the AI provider and what it cost.
const mongoose = require("mongoose");
const { Schema } = mongoose;

const count = { type: Number, default: 0 };
const usageSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    day: { type: String, required: true },
    requests: count,
    inputTokens: count,
    outputTokens: count,
    failures: count,
    createdAt: { type: Date, default: Date.now, expires: 180 * 24 * 60 * 60 }, // kept six months
});
usageSchema.index({ user: 1, day: 1 }, { unique: true });
usageSchema.index({ day: 1 });

module.exports = mongoose.models.AiUsage || mongoose.model("AiUsage", usageSchema);
