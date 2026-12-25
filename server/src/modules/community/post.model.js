const mongoose = require("mongoose");
const { Schema } = mongoose;

const postSchema = new Schema(
    {
        author: { type: Schema.Types.ObjectId, ref: "User", required: true },
        title: { type: String, required: true, trim: true, maxlength: 160 },
        slug: { type: String, required: true, unique: true, lowercase: true },
        body: { type: String, required: true, maxlength: 40000 },
        destination: { type: Schema.Types.ObjectId, ref: "Destination" },
        trip: { type: Schema.Types.ObjectId, ref: "Trip" }, // set when sharing an itinerary
        tags: [{ type: String, trim: true, lowercase: true }],
        status: { type: String, enum: ["draft", "published"], default: "draft" },
    },
    { timestamps: true }
);

postSchema.index({ status: 1, createdAt: -1 });
postSchema.index({ author: 1 });

module.exports = mongoose.model("Post", postSchema);
