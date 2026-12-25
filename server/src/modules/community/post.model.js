const mongoose = require("mongoose");
const { Schema } = mongoose;

const postSchema = new Schema(
    {
        author: { type: Schema.Types.ObjectId, ref: "User", required: true },
        type: { type: String, enum: ["post", "blog"], default: "post" },
        title: { type: String, required: true, trim: true, maxlength: 160 },
        slug: { type: String, required: true, unique: true, lowercase: true },
        body: { type: String, required: true, maxlength: 40000 },
        images: [{ _id: false, url: { type: String, required: true }, filename: String }],
        destination: { type: Schema.Types.ObjectId, ref: "Destination" },
        trip: { type: Schema.Types.ObjectId, ref: "Trip" }, // set when sharing an itinerary
        tags: [{ type: String, trim: true, lowercase: true }],
        status: { type: String, enum: ["draft", "published"], default: "draft" },
        likeCount: { type: Number, default: 0, min: 0 },
        commentCount: { type: Number, default: 0, min: 0 },
    },
    { timestamps: true }
);

postSchema.index({ status: 1, createdAt: -1 });
postSchema.index({ author: 1, createdAt: -1 });

module.exports = mongoose.model("Post", postSchema);
