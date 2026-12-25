// Posts, photos, likes, comments, follows, profiles, reviews with photos, ratings and reports.
const fs = require("node:fs");
const path = require("node:path");
const h = require("./helpers/harness")("community");
const test = require("node:test");
const assert = require("node:assert/strict");
const signIn = require("./helpers/api")(h);

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
const onDisk = (url) => fs.existsSync(path.join(__dirname, "..", "public", url));
let ana, bo, admin, guest, post;

test.before(async () => {
    await h.start();
    if (!h.dbUp) return;
    require("../src/config").cloudinary.enabled = false; // photos go to disk in tests
    await require("../seeds/destinations").seedDestinations();
    ana = await signIn("ana", { displayName: "Ana", bio: "Hills.", phone: "555" });
    bo = await signIn("bo_b");
    admin = await signIn("root_admin", { role: "admin" });
    guest = await signIn();
});
test.after(h.stop);

test("a post with photos: public to read, only its writer changes it", async (t) => {
    if (h.skip(t)) return;
    assert.equal((await guest.form("POST", "/community/posts", { title: "Hello", body: "Hi all" })).status, 401);
    assert.equal((await ana.form("POST", "/community/posts", { title: "Hello", body: "Hi all" }, Array(7).fill(PNG))).status, 400);
    assert.equal((await ana.form("POST", "/community/posts", { title: "Hello", body: "Hi all" }, [Buffer.from("<script>")])).status, 400);
    const made = await ana.form("POST", "/community/posts", { type: "blog", title: "Snow walk", body: "<b>bold</b> " + "long ".repeat(100), destination: "manali" }, [PNG, PNG]);
    assert.equal(made.status, 201, JSON.stringify(made.body));
    post = made.body.post;
    assert.deepEqual([post.type, post.images.length, post.destination.name, post.mine], ["blog", 2, "Manali", true]);
    assert.ok(onDisk(post.images[0].url));

    const feed = (await guest.call("GET", "/community/posts")).body;
    assert.equal(feed.posts[0].title, "Snow walk");
    assert.ok(feed.posts[0].body.endsWith("…"), "the feed shows the beginning");
    assert.equal((await guest.call("GET", `/community/posts/${post.id}`)).body.post.body.startsWith("<b>bold</b>"), true, "stored as text");

    assert.equal((await bo.form("PATCH", `/community/posts/${post.id}`, { title: "Mine now" })).status, 404);
    assert.equal((await bo.call("DELETE", `/community/posts/${post.id}`)).status, 404);
    const edited = (await ana.form("PATCH", `/community/posts/${post.id}`, { title: "Snow walk II", remove: post.images[0].id })).body.post;
    assert.deepEqual([edited.title, edited.images.length], ["Snow walk II", 1]);
    assert.ok(!onDisk(post.images[0].url), "a removed photo is deleted");
});

test("likes, comments, follows and the public profile", async (t) => {
    if (h.skip(t)) return;
    await Promise.all([1, 2, 3].map(() => bo.call("PUT", `/community/posts/${post.id}/like`, { on: true })));
    assert.equal((await ana.call("GET", `/community/posts/${post.id}`)).body.post.likes, 1);
    assert.equal((await bo.call("PUT", `/community/posts/${post.id}/like`, { on: false })).body.likes, 0);
    assert.equal((await guest.call("PUT", `/community/posts/${post.id}/like`, { on: true })).status, 401);

    const said = (await bo.call("POST", `/community/posts/${post.id}/comments`, { text: "Lovely" })).body;
    assert.deepEqual([said.post.comments, said.comments[0].canDelete], [1, true]);
    const eve = await signIn("eve_e");
    assert.equal((await eve.call("DELETE", `/community/posts/${post.id}/comments/${said.comments[0].id}`)).status, 404);
    assert.equal((await ana.call("DELETE", `/community/posts/${post.id}/comments/${said.comments[0].id}`)).body.post.comments, 0, "the post's writer may tidy up");

    assert.equal((await bo.call("GET", "/community/posts?feed=following")).body.posts.length, 0);
    assert.equal((await guest.call("GET", "/community/posts?feed=following")).status, 401);
    assert.equal((await ana.call("PUT", "/community/travellers/ana/follow", { on: true })).status, 400);
    const followed = (await bo.call("PUT", "/community/travellers/ANA/follow", { on: true })).body.traveller;
    assert.deepEqual([followed.followers, followed.followed, followed.posts], [1, true, 1]);
    assert.equal((await bo.call("GET", "/community/posts?feed=following")).body.posts.length, 1);

    const seen = JSON.stringify((await guest.call("GET", "/community/travellers/ana")).body);
    assert.ok(seen.includes("Hills.") && !seen.includes("555") && !seen.includes("@example.com"), "no private details");
});

test("reviews can be edited and carry photos; sights can be rated", async (t) => {
    if (h.skip(t)) return;
    assert.equal((await bo.form("POST", "/destinations/manali/reviews", { rating: "4", comment: "Cold and fine" }, [PNG])).status, 201);
    let detail = (await bo.call("GET", "/destinations/manali")).body;
    const review = detail.reviews.find((r) => r.mine);
    assert.equal(review.images.length, 1);
    assert.equal((await ana.form("PATCH", `/destinations/manali/reviews/${review.id}`, { rating: "1", comment: "not mine" })).status, 404);
    assert.equal((await bo.form("PATCH", `/destinations/manali/reviews/${review.id}`, { rating: "5", comment: "Better on day two", remove: review.images[0].id })).status, 200);
    detail = (await bo.call("GET", "/destinations/manali")).body;
    assert.deepEqual([detail.destination.rating, detail.reviews.find((r) => r.mine).images.length], [5, 0]);
    assert.ok(!onDisk(review.images[0].url));

    const sight = detail.destination.attractions[0].name;
    const rate = (who, rating, name = sight) => who.call("PUT", "/destinations/manali/attractions/rating", { name, rating });
    await rate(bo, 2);
    await rate(bo, 4);
    assert.deepEqual((await rate(ana, 5)).body, { rating: 4.5, ratings: 2, myRating: 5 });
    assert.equal((await rate(bo, 4, "Nowhere")).status, 404);
    assert.equal((await rate(guest, 4)).status, 401);
});

test("reports reach the admin, who dismisses or removes", async (t) => {
    if (h.skip(t)) return;
    const flag = (who, kind, id) => who.call("POST", "/community/reports", { kind, id, reason: "Looks like spam" });
    assert.equal((await flag(ana, "post", post.id)).status, 400, "not your own");
    assert.equal((await flag(bo, "post", post.id)).status, 201);
    assert.equal((await flag(bo, "post", post.id)).status, 201);
    assert.equal((await bo.call("GET", "/admin/reports")).status, 403);
    let items = (await admin.call("GET", "/admin/reports")).body.items;
    assert.deepEqual([items.length, items[0].count, items[0].kind, items[0].author], [1, 1, "post", "ana"]);
    await admin.call("POST", `/admin/reports/${post.id}`, { action: "dismiss" });
    assert.equal((await guest.call("GET", `/community/posts/${post.id}`)).status, 200);

    await flag(bo, "post", post.id);
    await admin.call("POST", `/admin/reports/${post.id}`, { action: "remove" });
    assert.equal((await guest.call("GET", `/community/posts/${post.id}`)).status, 404);
    assert.equal((await admin.call("GET", "/admin/reports")).body.items.length, 0);
});

test("suspension hides a traveller; deleting the account removes what they made", async (t) => {
    if (h.skip(t)) return;
    const mine = (await ana.form("POST", "/community/posts", { title: "Last one", body: "bye" }, [PNG])).body.post;
    await bo.call("PUT", `/community/posts/${mine.id}/like`, { on: true });
    await admin.call("PATCH", `/admin/users/${ana.user.id}`, { suspended: true });
    assert.equal((await guest.call("GET", `/community/posts/${mine.id}`)).status, 404);
    assert.equal((await guest.call("GET", "/community/travellers/ana")).status, 404);
    await admin.call("DELETE", `/admin/users/${ana.user.id}`);
    const { Like, Follow } = require("../src/modules/community/social.models");
    assert.deepEqual([await Like.countDocuments(), await Follow.countDocuments()], [0, 0]);
    assert.ok(!onDisk(mine.images[0].url));
});
