const mongoose = require("mongoose");
const { Schema } = mongoose;

const CATEGORIES = ["transport", "stay", "food", "activity", "shopping", "other"];
const METHODS = ["cash", "card", "upi", "bank", "wallet", "other"];
const code = { type: String, match: /^[A-Z]{3}$/, required: true };

const expenseSchema = new Schema(
    {
        trip: { type: Schema.Types.ObjectId, ref: "Trip", required: true },
        title: { type: String, required: true, trim: true, maxlength: 120 },
        amount: { type: Number, required: true, min: 0.01 },
        currency: code,
        // the amount in the trip's currency at the rate of the day it was recorded, so that
        // totals do not drift when exchange rates move
        baseAmount: { type: Number, required: true, min: 0 },
        baseCurrency: code,
        category: { type: String, enum: CATEGORIES, default: "other" },
        spentOn: { type: Date, required: true },
        method: { type: String, enum: METHODS, default: "cash" },
        notes: { type: String, trim: true, maxlength: 1000 },
        // ids of trip.people; an empty splitBetween means everyone
        paidBy: Schema.Types.ObjectId,
        splitBetween: [Schema.Types.ObjectId],
        receipt: { type: { type: String }, size: Number }, // the file itself is in Receipt
    },
    { timestamps: true }
);

expenseSchema.index({ trip: 1, spentOn: -1 });

const Expense = mongoose.model("Expense", expenseSchema);
Expense.CATEGORIES = CATEGORIES;
Expense.METHODS = METHODS;
module.exports = Expense;
