// Comments, likes, follows and reports. A like or a follow is one row per pair, so doing it
// twice changes nothing.
const mongoose = require("mongoose");
const { Schema } = mongoose;
const ref = (model) => ({ type: Schema.Types.ObjectId, ref: model, required: true });
const make = (name, fields, ...indexes) => {
    const schema = new Schema(fields, { timestamps: true });
    for (const [keys, options] of indexes) schema.index(keys, options);
    return mongoose.model(name, schema);
};

const REPORTABLE = ["post", "comment", "review"];

module.exports = {
    REPORTABLE,
    Comment: make("Comment", { post: ref("Post"), author: ref("User"), text: { type: String, required: true, trim: true, maxlength: 1000 } }, [{ post: 1, createdAt: 1 }], [{ author: 1 }]),
    Like: make("Like", { post: ref("Post"), user: ref("User") }, [{ post: 1, user: 1 }, { unique: true }]),
    Follow: make("Follow", { follower: ref("User"), following: ref("User") }, [{ follower: 1, following: 1 }, { unique: true }], [{ following: 1 }]),
    Report: make(
        "Report",
        { kind: { type: String, enum: REPORTABLE, required: true }, target: { type: Schema.Types.ObjectId, required: true }, reporter: ref("User"), reason: { type: String, required: true, maxlength: 300 } },
        [{ target: 1, reporter: 1 }, { unique: true }]
    ),
};
