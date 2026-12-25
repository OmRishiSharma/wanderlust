// "Report this": travellers flag content, administrators decide.
const { Comment, Report } = require("./social.models");
const Post = require("./post.model");
const DestinationReview = require("../destinations/destinationReview.model");
const community = require("./community.service");
const { removeImage } = require("../../services/storage");
const ExpressError = require("../../utils/ExpressError");

const MODELS = { post: Post, comment: Comment, review: DestinationReview };

async function report(userId, { kind, id, reason }) {
    const target = await MODELS[kind].findById(id).select("author");
    if (!target) throw new ExpressError(404, "That is no longer there.");
    if (String(target.author) === String(userId)) throw new ExpressError(400, "You cannot report your own content.");
    await Report.updateOne({ target: target._id, reporter: userId }, { kind, reason }, { upsert: true });
}

// Open reports grouped by what was reported, most reported first.
async function open() {
    const groups = await Report.aggregate([
        { $group: { _id: { target: "$target", kind: "$kind" }, count: { $sum: 1 }, reasons: { $push: "$reason" }, latest: { $max: "$createdAt" } } },
        { $sort: { count: -1, latest: -1 } },
        { $limit: 100 },
    ]);
    const items = await Promise.all(
        groups.map(async ({ _id: { target, kind }, count, reasons }) => {
            const doc = await MODELS[kind].findById(target).populate("author", "username").lean();
            if (!doc) return null;
            const text = kind === "post" ? `${doc.title}: ${doc.body}` : doc.text || doc.comment;
            return { id: String(target), kind, count, reasons: reasons.slice(0, 5), author: doc.author?.username || "Former member", text: text.slice(0, 300), postId: kind === "post" ? String(target) : doc.post ? String(doc.post) : null };
        })
    );
    return { items: items.filter(Boolean) };
}

async function resolve(targetId, { action }) {
    const found = await Report.findOne({ target: targetId }).lean();
    if (!found) throw new ExpressError(404, "There is no open report for that.");
    if (action === "remove") {
        const doc = await MODELS[found.kind].findById(targetId);
        if (doc && found.kind === "post") await community.destroy([doc]);
        else if (doc) {
            await doc.deleteOne();
            if (found.kind === "comment") await community.recount(doc.post);
            else {
                await DestinationReview.refresh(doc.destination);
                await Promise.all(doc.images.map(removeImage));
            }
        }
    }
    await Report.deleteMany({ target: targetId });
}

module.exports = { report, open, resolve };
