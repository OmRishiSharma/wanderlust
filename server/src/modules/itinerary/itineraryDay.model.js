const mongoose = require("mongoose");
const { money, point } = require("../../utils/schemaTypes");
const { Schema } = mongoose;

const ACTIVITY_TYPES = ["sight", "food", "transport", "stay", "activity", "other"];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const activitySchema = new Schema({
    title: { type: String, required: true, trim: true, maxlength: 160 },
    type: { type: String, enum: ACTIVITY_TYPES, default: "activity" },
    startTime: { type: String, match: HHMM }, // local time at the destination
    endTime: { type: String, match: HHMM },
    durationMinutes: { type: Number, min: 0, max: 1440 },
    place: { name: String, geometry: point },
    cost: money,
    notes: { type: String, trim: true, maxlength: 1000 },
});

// One document per day of a trip; activities are kept in display order.
const itineraryDaySchema = new Schema(
    {
        trip: { type: Schema.Types.ObjectId, ref: "Trip", required: true },
        date: { type: Date, required: true },
        title: { type: String, trim: true, maxlength: 120 },
        activities: [activitySchema],
    },
    { timestamps: true }
);

itineraryDaySchema.index({ trip: 1, date: 1 }, { unique: true });

const ItineraryDay = mongoose.model("ItineraryDay", itineraryDaySchema);
ItineraryDay.ACTIVITY_TYPES = ACTIVITY_TYPES;
module.exports = ItineraryDay;
