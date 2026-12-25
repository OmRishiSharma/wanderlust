// Stars for one sight of a destination; one per traveller, changeable.
const mongoose = require("mongoose");
const { Schema } = mongoose;

const schema = new Schema(
    {
        destination: { type: Schema.Types.ObjectId, ref: "Destination", required: true },
        attraction: { type: String, required: true },
        author: { type: Schema.Types.ObjectId, ref: "User", required: true },
        rating: { type: Number, required: true, min: 1, max: 5 },
    },
    { timestamps: true }
);
schema.index({ destination: 1, attraction: 1, author: 1 }, { unique: true });
schema.index({ author: 1 });

module.exports = mongoose.model("AttractionRating", schema);
