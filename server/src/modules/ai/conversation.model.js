const mongoose = require("mongoose");
const { Schema } = mongoose;

const messageSchema = new Schema({
    role: { type: String, enum: ["user", "assistant"], required: true },
    text: { type: String, required: true, maxlength: 4000 },
    // The validated structured part of a reply (plan, changes, packing list, ...).
    data: { type: Schema.Types.Mixed, default: null },
    source: { type: String, enum: ["ai", "basic"] },
    promptVersion: String,
    // Set once a plan has been saved, or a change applied, so it cannot happen twice.
    savedTrip: { type: Schema.Types.ObjectId, ref: "Trip" },
    createdAt: { type: Date, default: Date.now },
});

const conversationSchema = new Schema(
    {
        user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
        title: { type: String, maxlength: 80, default: "New conversation" },
        trip: { type: Schema.Types.ObjectId, ref: "Trip" },
        messages: [messageSchema],
    },
    { timestamps: true, minimize: false }
);

module.exports = mongoose.models.Conversation || mongoose.model("Conversation", conversationSchema);
