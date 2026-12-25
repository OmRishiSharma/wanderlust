// Receipts are financial documents, so they live in the database and are only ever sent to
// people on the trip. (Photo uploads elsewhere get public addresses, which would not do.)
const mongoose = require("mongoose");
const { Schema } = mongoose;

const receiptSchema = new Schema(
    {
        expense: { type: Schema.Types.ObjectId, ref: "Expense", required: true, unique: true },
        trip: { type: Schema.Types.ObjectId, ref: "Trip", required: true, index: true },
        owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
        type: { type: String, required: true },
        size: { type: Number, required: true },
        data: { type: Buffer, required: true },
    },
    { timestamps: true }
);

module.exports = mongoose.model("Receipt", receiptSchema);
