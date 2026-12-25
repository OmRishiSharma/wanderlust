// The travel community: posts and blogs with photos, likes, comments, follows, profiles.
const crypto = require("crypto");
const Post = require("./post.model");
const { Comment, Like, Follow, Report } = require("./social.models");
const User = require("../users/user.model");
const Destination = require("../destinations/destination.model");
const { saveImages, removeImage, uploadsEnabled } = require("../../services/storage");
const ExpressError = require("../../utils/ExpressError");
const { escapeRegex } = require("../listings/search");

const MAX_PHOTOS = 6;
const PAGE = 10;

const nameOf = (u) => (u ? u.displayName || u.username : "Former member");
const author = (u) => (u ? { username: u.username, name: nameOf(u), avatarUrl: u.avatar?.url || null } : { username: null, name: "Former member", avatarUrl: null });
const AUTHOR = "username displayName avatar";
const hidden = () => User.distinct("_id", { suspended: true });

async function toPosts(docs, userId, full = false) {
    const liked = userId ? new Set((await Like.find({ user: userId, post: { $in: docs.map((d) => d._id) } }).lean()).map((l) => String(l.post))) : new Set();
    return docs.map((p) => ({
        id: String(p._id),
        type: p.type,
        title: p.title,
        body: full || p.body.length <= 280 ? p.body : `${p.body.slice(0, 280).trimEnd()}…`,
        images: p.images.map((i) => ({ url: i.url, id: i.filename || i.url })),
        destination: p.destination ? { slug: p.destination.slug, name: p.destination.name } : null,
        author: author(p.author),
        likes: p.likeCount,
        comments: p.commentCount,
        liked: liked.has(String(p._id)),
        mine: Boolean(userId && p.author && String(p.author._id) === String(userId)),
        createdAt: p.createdAt,
        edited: p.updatedAt - p.createdAt > 60000,
    }));
}

const query = (filter) => Post.find(filter).populate("author", AUTHOR).populate("destination", "slug name");

async function list({ feed, author: username, destination, page }, user) {
    const filter = { status: "published", author: { $nin: await hidden() } };
    if (feed === "following") {
        if (!user) throw new ExpressError(401, "Please log in to see who you follow.");
        filter.author.$in = await Follow.distinct("following", { follower: user._id });
    }
    if (username) filter.author.$in = [(await findTraveller(username))._id];
    if (destination) filter.destination = (await Destination.findOne({ slug: destination }).select("_id"))?._id || null;
    const [docs, total] = await Promise.all([
        query(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE).limit(PAGE).lean(),
        Post.countDocuments(filter),
    ]);
    return { posts: await toPosts(docs, user?._id), page, pages: Math.max(1, Math.ceil(total / PAGE)) };
}

async function findPost(id) {
    const post = await query({ _id: id, status: "published", author: { $nin: await hidden() } }).findOne().lean();
    if (!post) throw new ExpressError(404, "That post does not exist.");
    return post;
}

async function get(id, user) {
    const post = await findPost(id);
    const comments = await Comment.find({ post: post._id, author: { $nin: await hidden() } }).sort({ createdAt: -1 }).limit(100).populate("author", AUTHOR).lean();
    const mine = (who) => Boolean(user && who && String(who._id) === String(user._id));
    const admin = user?.role === "admin";
    return {
        post: (await toPosts([post], user?._id, true))[0],
        comments: comments.reverse().map((c) => ({
            id: String(c._id),
            text: c.text,
            author: author(c.author),
            mine: mine(c.author),
            canDelete: admin || mine(c.author) || mine(post.author),
            createdAt: c.createdAt,
        })),
        uploadsEnabled,
    };
}

async function destinationId(slug) {
    if (!slug) return undefined;
    const found = await Destination.findOne({ slug }).select("_id");
    if (!found) throw new ExpressError(400, "That destination is not in the guide.");
    return found._id;
}

// Checks the count before anything is stored, so a refused upload leaves no files behind.
async function photos(files, already) {
    if (already + files.length > MAX_PHOTOS) throw new ExpressError(400, `A post can have up to ${MAX_PHOTOS} photos.`);
    return saveImages(files);
}

async function create(user, data, files = []) {
    const destination = await destinationId(data.destination);
    const images = await photos(files, 0);
    const slug = `${data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "post"}-${crypto.randomBytes(4).toString("hex")}`;
    const post = await Post.create({ author: user._id, type: data.type, title: data.title, body: data.body, destination, images, slug, status: "published" });
    return get(post._id, user);
}

async function findOwnPost(id, user) {
    const post = await Post.findOne({ _id: id, author: user._id });
    if (!post) throw new ExpressError(404, "That post does not exist, or is not yours.");
    return post;
}

async function update(id, user, data, files = []) {
    const post = await findOwnPost(id, user);
    const drop = new Set([].concat(data.remove || []));
    const removed = post.images.filter((i) => drop.has(i.filename || i.url));
    const kept = post.images.filter((i) => !drop.has(i.filename || i.url));
    const destination = data.destination === undefined ? post.destination : await destinationId(data.destination);
    const added = await photos(files, kept.length);
    for (const key of ["type", "title", "body"]) if (data[key] !== undefined) post[key] = data[key];
    post.destination = destination;
    post.images = [...kept, ...added];
    await post.save();
    await Promise.all(removed.map(removeImage));
    return get(post._id, user);
}

// Removes posts and everything that hangs on them.
async function destroy(posts) {
    const ids = posts.map((p) => p._id);
    const comments = await Comment.distinct("_id", { post: { $in: ids } });
    await Promise.all([
        Report.deleteMany({ target: { $in: [...ids, ...comments] } }),
        Comment.deleteMany({ post: { $in: ids } }),
        Like.deleteMany({ post: { $in: ids } }),
        Post.deleteMany({ _id: { $in: ids } }),
    ]);
    await Promise.all(posts.flatMap((p) => p.images).map(removeImage));
}

async function remove(id, user) {
    const post = await Post.findOne({ _id: id, ...(user.role !== "admin" && { author: user._id }) });
    if (!post) throw new ExpressError(404, "That post does not exist, or is not yours.");
    await destroy([post]);
}

// The count is taken from the likes themselves, so it cannot drift.
async function like(id, user, { on }) {
    const post = await findPost(id);
    const key = { post: post._id, user: user._id };
    if (on) {
        await Like.updateOne(key, { $setOnInsert: key }, { upsert: true }).catch((e) => {
            if (e.code !== 11000) throw e;
        });
    } else await Like.deleteOne(key);
    const likes = await Like.countDocuments({ post: post._id });
    await Post.updateOne({ _id: post._id }, { likeCount: likes }, { timestamps: false });
    return { liked: on, likes };
}

const recount = async (postId) => Post.updateOne({ _id: postId }, { commentCount: await Comment.countDocuments({ post: postId }) }, { timestamps: false });

async function comment(id, user, { text }) {
    const post = await findPost(id);
    await Comment.create({ post: post._id, author: user._id, text });
    await recount(post._id);
    return get(id, user);
}

// The writer of the comment, the writer of the post, or an admin.
async function removeComment(id, commentId, user) {
    const found = await Comment.findOne({ _id: commentId, post: id });
    const post = found && (await Post.findById(found.post).select("author"));
    const allowed = found && (user.role === "admin" || String(found.author) === String(user._id) || String(post?.author) === String(user._id));
    if (!allowed) throw new ExpressError(404, "That comment does not exist, or you cannot remove it.");
    await Promise.all([found.deleteOne(), Report.deleteMany({ target: found._id })]);
    await recount(id);
    return get(id, user);
}

async function findTraveller(username) {
    const user = await User.findOne({ username: new RegExp(`^${escapeRegex(username)}$`, "i"), suspended: { $ne: true } });
    if (!user) throw new ExpressError(404, "That traveller does not exist.");
    return user;
}

// Only what a traveller puts forward: never email, phone, town or preferences.
async function profile(username, viewer) {
    const user = await findTraveller(username);
    const [followers, following, posts, followed] = await Promise.all([
        Follow.countDocuments({ following: user._id }),
        Follow.countDocuments({ follower: user._id }),
        Post.countDocuments({ author: user._id, status: "published" }),
        viewer ? Follow.exists({ follower: viewer._id, following: user._id }) : null,
    ]);
    return {
        traveller: { ...author(user), bio: user.bio || "", joined: user.createdAt, followers, following, posts, followed: Boolean(followed), me: Boolean(viewer && String(viewer._id) === String(user._id)) },
    };
}

async function follow(username, viewer, { on }) {
    const user = await findTraveller(username);
    if (String(user._id) === String(viewer._id)) throw new ExpressError(400, "You cannot follow yourself.");
    const key = { follower: viewer._id, following: user._id };
    if (on) {
        await Follow.updateOne(key, { $setOnInsert: key }, { upsert: true }).catch((e) => {
            if (e.code !== 11000) throw e;
        });
    } else await Follow.deleteOne(key);
    return profile(username, viewer);
}

async function removeForUser(userId) {
    await destroy(await Post.find({ author: userId }));
    const [commented, liked] = await Promise.all([Comment.distinct("post", { author: userId }), Like.distinct("post", { user: userId })]);
    await Promise.all([
        Comment.deleteMany({ author: userId }),
        Like.deleteMany({ user: userId }),
        Follow.deleteMany({ $or: [{ follower: userId }, { following: userId }] }),
        Report.deleteMany({ reporter: userId }),
    ]);
    await Promise.all([
        ...commented.map(recount),
        ...liked.map(async (post) => Post.updateOne({ _id: post }, { likeCount: await Like.countDocuments({ post }) }, { timestamps: false })),
    ]);
}

module.exports = { list, get, create, update, remove, like, comment, removeComment, profile, follow, removeForUser, destroy, recount };
