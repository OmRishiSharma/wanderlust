const mongoose = require("mongoose");
const { money } = require("../../utils/schemaTypes");
const { Schema } = mongoose;

const STATUSES = ["planning", "booked", "completed", "archived"];
const VISIBILITY = ["private", "unlisted", "public"];
const ROLES = ["viewer", "editor"];

const tripSchema = new Schema(
    {
        owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
        title: { type: String, required: true, trim: true, maxlength: 120 },
        destinations: [{ type: Schema.Types.ObjectId, ref: "Destination" }],
        place: { type: String, trim: true, maxlength: 80 }, // destination name, also for places not in the catalogue
        description: { type: String, trim: true, maxlength: 2000 },
        preferences: { travelStyle: String, pace: String, interests: [String] },
        shareToken: String, // present while a read-only link is active
        startDate: Date,
        endDate: {
            type: Date,
            validate: {
                validator(value) {
                    return !value || !this.startDate || value >= this.startDate;
                },
                message: "A trip cannot end before it starts.",
            },
        },
        travellers: { type: Number, default: 1, min: 1, max: 50 },
        budget: money,
        // planned amounts per expense category, in the budget's currency
        categoryBudgets: Object.fromEntries(["transport", "stay", "food", "activity", "shopping", "other"].map((c) => [c, { type: Number, min: 0 }])),
        // who shares costs on this trip; names only, no accounts needed
        people: [{ name: { type: String, required: true, trim: true, maxlength: 40 }, user: { type: Schema.Types.ObjectId, ref: "User" } }],
        status: { type: String, enum: STATUSES, default: "planning" },
        visibility: { type: String, enum: VISIBILITY, default: "private" },
        collaborators: [
            {
                _id: false,
                user: { type: Schema.Types.ObjectId, ref: "User", required: true },
                role: { type: String, enum: ROLES, default: "viewer" },
            },
        ],
    },
    { timestamps: true }
);

tripSchema.index({ owner: 1, startDate: -1 });
tripSchema.index({ shareToken: 1 }, { unique: true, sparse: true });
tripSchema.index({ "collaborators.user": 1 });

const Trip = mongoose.model("Trip", tripSchema);
Trip.STATUSES = STATUSES;
Trip.VISIBILITY = VISIBILITY;
module.exports = Trip;
