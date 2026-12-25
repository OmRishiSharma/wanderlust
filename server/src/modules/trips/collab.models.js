const mongoose = require("mongoose");
const { Schema } = mongoose;
const ref = (model) => ({ type: Schema.Types.ObjectId, ref: model, required: true });

const invitationSchema = new Schema(
    { trip: ref("Trip"), user: ref("User"), invitedBy: ref("User"), role: { type: String, enum: ["viewer", "editor"], default: "viewer" } },
    { timestamps: true }
);
invitationSchema.index({ trip: 1, user: 1 }, { unique: true });
invitationSchema.index({ user: 1 });

// A place someone on the trip would like to go.
const suggestionSchema = new Schema(
    { trip: ref("Trip"), by: ref("User"), text: { type: String, required: true, trim: true, maxlength: 80 }, note: { type: String, trim: true, maxlength: 300 } },
    { timestamps: true }
);
suggestionSchema.index({ trip: 1 });

// One vote per person for an activity or a suggestion.
const voteSchema = new Schema({ trip: ref("Trip"), target: { type: Schema.Types.ObjectId, required: true }, user: ref("User") });
voteSchema.index({ target: 1, user: 1 }, { unique: true });
voteSchema.index({ trip: 1 });

module.exports = {
    Invitation: mongoose.model("TripInvitation", invitationSchema),
    Suggestion: mongoose.model("TripSuggestion", suggestionSchema),
    Vote: mongoose.model("TripVote", voteSchema),
};
