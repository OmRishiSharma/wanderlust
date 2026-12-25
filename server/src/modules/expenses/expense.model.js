const mongoose = require("mongoose");
const { currencyField } = require("../../utils/schemaTypes");
const { Schema } = mongoose;

const CATEGORIES = ["stay", "transport", "food", "activity", "shopping", "other"];

const expenseSchema = new Schema(
    {
        trip: { type: Schema.Types.ObjectId, ref: "Trip", required: true },
        paidBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
        title: { type: String, required: true, trim: true, maxlength: 120 },
        amount: { type: Number, required: true, min: 0.01 },
        currency: currencyField,
        category: { type: String, enum: CATEGORIES, default: "other" },
        spentOn: { type: Date, required: true },
        splitBetween: [{ type: Schema.Types.ObjectId, ref: "User" }],
    },
    { timestamps: true }
);

expenseSchema.index({ trip: 1, spentOn: -1 });

const Expense = mongoose.model("Expense", expenseSchema);
Expense.CATEGORIES = CATEGORIES;
module.exports = Expense;
