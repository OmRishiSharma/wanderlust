// What travellers say about a destination. One review per person per place.
const mongoose = require("mongoose");
const { Schema } = mongoose;

const schema = new Schema(
    {
        destination: { type: Schema.Types.ObjectId, ref: "Destination", required: true },
        author: { type: Schema.Types.ObjectId, ref: "User", required: true },
        rating: { type: Number, required: true, min: 1, max: 5 },
        comment: { type: String, required: true, trim: true, maxlength: 1000 },
        images: [{ _id: false, url: { type: String, required: true }, filename: String }],
    },
    { timestamps: true }
);
schema.index({ destination: 1, author: 1 }, { unique: true });
schema.index({ destination: 1, createdAt: -1 });
schema.index({ author: 1 });

// Keeps the average and count stored on the destination, so lists can filter and sort by them.
schema.statics.refresh = async function refresh(destinationId) {
    const [row] = await this.aggregate([
        { $match: { destination: new mongoose.Types.ObjectId(String(destinationId)) } },
        { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    await mongoose.model("Destination").updateOne(
        { _id: destinationId },
        { avgRating: row ? Math.round(row.avg * 10) / 10 : 0, reviewCount: row ? row.count : 0 }
    );
};

module.exports = mongoose.model("DestinationReview", schema);
