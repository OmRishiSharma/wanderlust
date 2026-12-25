const fs = require("fs");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers/harness")("crud");

const UPLOADS = path.join(__dirname, "..", "public", "uploads");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const fields = (over = {}) => ({
    "listing[title]": "A lovely cabin", "listing[description]": "Quiet, warm and very comfortable.", "listing[location]": "Manali",
    "listing[country]": "India", "listing[price]": "4200", "listing[currency]": "INR", "listing[category]": "Cabin", "listing[maxGuests]": "4", ...over,
});
function form(data, files = []) {
    const f = new FormData();
    for (const [k, v] of Object.entries(data)) {
        if (Array.isArray(v)) v.forEach((x) => f.append(k, x));
        else f.append(k, v);
    }
    files.forEach(({ buf = PNG, type = "image/png", name = "photo.png" }) => f.append("images", new Blob([buf], { type }), name));
    return f;
}
const uploaded = () => (fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).filter((n) => n !== ".gitkeep") : []);

let before;
test.before(async () => {
    before = new Set(uploaded());
    await h.start();
});
test.after(async () => {
    // remove anything a failed test left behind
    for (const f of uploaded()) if (!before.has(f)) fs.unlinkSync(path.join(UPLOADS, f));
    await h.stop();
});
const mine = async (username) => {
    const u = await h.user({ username });
    const c = h.client();
    await c.login(username);
    return { u, c };
};

test("creating a listing needs login; valid multi-photo create stores gallery + cover", async (t) => {
    if (h.skip(t)) return;
    const { Listing } = h.models();
    assert.equal((await h.client().postForm("/listings", form(fields()))).location, "/login");

    const { u, c } = await mine("creator");
    const r = await c.postForm("/listings", form(fields({ "listing[amenities]": ["Wi-Fi", "Fireplace"] }), [{}, {}, {}]));
    assert.equal(r.status, 302);
    const l = await Listing.findOne({ owner: u._id });
    assert.equal(l.images.length, 3);
    assert.equal(l.image.url, l.images[0].url, "cover mirrors the first image");
    assert.deepEqual([...l.amenities], ["Wi-Fi", "Fireplace"]);
    assert.equal(l.currency, "INR");
    assert.equal(l.geometry && l.geometry.coordinates, undefined, "geocoding failure/unavailable must not block creation");
    for (const img of l.images) assert.ok(fs.existsSync(path.join(UPLOADS, img.filename)));
    // the page renders the gallery with all three photos
    const page = (await c.get(`/listings/${l._id}`)).text;
    assert.equal((page.match(/class="gallery-cell/g) || []).length, 3);
    assert.match(page, /Show all 3 photos/);
    // no coordinates => not on the map API, and no map panel on the page
    assert.ok(!page.includes("data-map-details"));
});

test("listing without any photo falls back to the default image", async (t) => {
    if (h.skip(t)) return;
    const { Listing } = h.models();
    const { u, c } = await mine("nophoto");
    await c.postForm("/listings", form(fields()));
    const l = await Listing.findOne({ owner: u._id });
    assert.equal(l.images.length, 0);
    assert.equal(l.image.url, Listing.DEFAULT_IMAGE);
    assert.equal((await c.get(`/listings/${l._id}`)).status, 200);
});

test("uploads: size, type, content and count limits", async (t) => {
    if (h.skip(t)) return;
    const { Listing } = h.models();
    const { u, c } = await mine("uploader");
    const filesBefore = uploaded().length;
    const post = (files, over) => c.postForm("/listings", form(fields(over), files));

    // too many (11)
    let r = await post(Array.from({ length: 11 }, () => ({})));
    assert.equal(r.status, 400);
    assert.match(r.text, /up to 10 images/);
    // too large (5 MB + 1)
    r = await post([{ buf: Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 + 1)]) }]);
    assert.equal(r.status, 400);
    assert.match(r.text, /5 MB or smaller/);
    // wrong declared type
    r = await post([{ buf: Buffer.from("<svg onload=alert(1)>"), type: "image/svg+xml", name: "x.svg" }]);
    assert.equal(r.status, 400);
    r = await post([{ buf: Buffer.from("plain text"), type: "text/plain", name: "x.txt" }]);
    assert.equal(r.status, 400);
    // declared as PNG but actually a script: magic bytes are checked
    r = await post([{ buf: Buffer.from("<?php system($_GET['c']); ?> ........"), type: "image/png", name: "evil.png" }]);
    assert.equal(r.status, 400);
    assert.match(r.text, /valid image/);
    // one good + one bad file: nothing is left on disk, no listing created
    r = await post([{}, { buf: Buffer.from("not an image at all, sorry"), type: "image/jpeg", name: "bad.jpg" }]);
    assert.equal(r.status, 400);
    assert.equal(uploaded().length, filesBefore, "failed requests must not leave orphaned files");
    assert.equal(await Listing.countDocuments({ owner: u._id }), 0);
    // exactly 10 is fine
    r = await post(Array.from({ length: 10 }, () => ({})));
    assert.equal(r.status, 302);
    assert.equal((await Listing.findOne({ owner: u._id })).images.length, 10);
});

test("validation: very long / short / invalid fields are rejected", async (t) => {
    if (h.skip(t)) return;
    const { Listing } = h.models();
    const { u, c } = await mine("validator2");
    const bad = [
        { "listing[title]": "x".repeat(121) }, { "listing[title]": "ab" }, { "listing[title]": "   " },
        { "listing[description]": "y".repeat(4001) }, { "listing[description]": "short" },
        { "listing[location]": "z".repeat(121) }, { "listing[country]": "" },
        { "listing[price]": "-1" }, { "listing[price]": "abc" }, { "listing[price]": "99999999999" },
        { "listing[category]": "Spaceship" }, { "listing[currency]": "BTC" }, { "listing[maxGuests]": "0" }, { "listing[maxGuests]": "21" },
        { "listing[image][url]": "javascript:alert(1)" }, { "listing[image][url]": "data:text/html,<script>1</script>" },
        { "listing[amenities]": "Teleporter" },
    ];
    for (const over of bad) {
        const r = await c.post("/listings", fields(over));
        assert.equal(r.status, 400, JSON.stringify(over).slice(0, 70));
    }
    assert.equal(await Listing.countDocuments({ owner: u._id }), 0);
    // boundaries are accepted; unknown/injected fields are stripped
    const ok = await c.post("/listings", fields({ "listing[title]": "x".repeat(120), "listing[description]": "y".repeat(4000), "listing[avgRating]": "5", "listing[owner]": "000000000000000000000000", "listing[$where]": "1" }));
    assert.equal(ok.status, 302);
    const l = await Listing.findOne({ owner: u._id });
    assert.equal(l.avgRating, 0, "mass-assignment of rating fields is ignored");
    assert.ok(l.owner.equals(u._id), "owner can't be spoofed");
});

test("only the owner (or an admin) can edit or delete — enforced server-side", async (t) => {
    if (h.skip(t)) return;
    const { Listing } = h.models();
    const owner = await h.user({ username: "real_owner" });
    const listing = await h.listing(owner, { title: "Owner's place" });
    const intruder = await mine("intruder");
    const id = listing._id;

    assert.equal((await h.client().get(`/listings/${id}/edit`)).location, `/login?next=${encodeURIComponent(`/listings/${id}/edit`)}`);
    // the page for other users has no edit/delete controls...
    const page = (await intruder.c.get(`/listings/${id}`)).text;
    assert.ok(!page.includes(`/listings/${id}/edit`) && !page.includes("?_method=DELETE&_csrf=") || !/Delete “Owner/.test(page));
    // ...and crafted requests are refused anyway
    assert.equal((await intruder.c.get(`/listings/${id}/edit`)).location, `/listings/${id}`);
    await intruder.c.post(`/listings/${id}?_method=PUT`, fields({ "listing[title]": "Hacked title" }));
    assert.equal((await Listing.findById(id)).title, "Owner's place");
    await intruder.c.post(`/listings/${id}?_method=DELETE`, {});
    assert.ok(await Listing.exists({ _id: id }));

    // an admin may edit and delete
    await h.user({ username: "site_admin", role: "admin" });
    const admin = h.client();
    await admin.login("site_admin");
    assert.equal((await admin.get(`/listings/${id}/edit`)).status, 200);
    await admin.post(`/listings/${id}?_method=PUT`, fields({ "listing[title]": "Edited by admin" }));
    assert.equal((await Listing.findById(id)).title, "Edited by admin");
    await admin.post(`/listings/${id}?_method=DELETE`, {});
    assert.ok(!(await Listing.exists({ _id: id })));
});

test("edit: remove photos, change cover, add photos; 10-photo cap enforced without data loss", async (t) => {
    if (h.skip(t)) return;
    const { Listing } = h.models();
    const { u, c } = await mine("editor");
    await c.postForm("/listings", form(fields(), [{}, {}, {}]));
    let l = await Listing.findOne({ owner: u._id });
    const [a, b, d] = l.images.map((i) => i.url);

    // make the 3rd photo the cover and remove the 2nd
    let r = await c.postForm(`/listings/${l._id}?_method=PUT`, form({ ...fields(), "listing[coverIndex]": "2", "listing[removeImages]": "1" }));
    assert.equal(r.status, 302);
    l = await Listing.findById(l._id);
    assert.deepEqual(l.images.map((i) => i.url), [d, a]);
    assert.equal(l.image.url, d);
    assert.ok(!fs.existsSync(path.join(UPLOADS, path.basename(b))), "removed photo is deleted from storage");

    // add one by link + two uploads
    r = await c.postForm(`/listings/${l._id}?_method=PUT`, form({ ...fields(), "listing[image][url]": "https://images.unsplash.com/photo-1?w=800" }, [{}, {}]));
    assert.equal(r.status, 302);
    l = await Listing.findById(l._id);
    assert.equal(l.images.length, 5);

    // over the cap: 5 existing + 6 new = 11 -> rejected, nothing changes, nothing orphaned
    const snapshot = l.images.map((i) => i.url);
    const filesNow = uploaded().length;
    r = await c.postForm(`/listings/${l._id}?_method=PUT`, form(fields(), Array.from({ length: 6 }, () => ({}))));
    assert.equal(r.status, 400);
    assert.deepEqual((await Listing.findById(l._id)).images.map((i) => i.url), snapshot);
    assert.equal(uploaded().length, filesNow);
    // ...but removing some first makes room
    r = await c.postForm(`/listings/${l._id}?_method=PUT`, form({ ...fields(), "listing[removeImages]": ["0", "1", "2"] }, Array.from({ length: 6 }, () => ({}))));
    assert.equal(r.status, 302);
    assert.equal((await Listing.findById(l._id)).images.length, 2 + 6);
});

test("deleting a listing cascades to reviews, bookings, night slots, favourites and uploaded files", async (t) => {
    if (h.skip(t)) return;
    const { Listing, Review, Booking, BookingNight, User } = h.models();
    const { c } = await mine("cascade_owner");
    await c.postForm("/listings", form(fields(), [{}, {}]));
    const owner = await User.findOne({ username: "cascade_owner" });
    const l = await Listing.findOne({ owner: owner._id });
    const files = l.images.map((i) => path.join(UPLOADS, i.filename));
    assert.ok(files.every((f) => fs.existsSync(f)));

    const guest = await h.user({ username: "cascade_guest" });
    await h.completedStay(l, guest);
    await Review.create({ rating: 5, comment: "Lovely", author: guest._id, listing: l._id });
    const gc = h.client();
    await gc.login("cascade_guest");
    await gc.post(`/listings/${l._id}/bookings`, { "booking[checkIn]": h.dayStr(10), "booking[checkOut]": h.dayStr(12), "booking[guests]": "1" });
    await gc.postJson(`/listings/${l._id}/favourite`, {});
    assert.ok((await BookingNight.countDocuments({ listing: l._id })) === 2);
    assert.ok((await User.findById(guest._id)).favourites.length === 1);

    // refused while a guest is still due: their booking would vanish with it
    await c.post(`/listings/${l._id}?_method=DELETE`, {});
    assert.equal(await Listing.countDocuments({ _id: l._id }), 1);
    await Booking.updateMany({ listing: l._id, checkOut: { $gt: new Date() } }, { status: "cancelled" });

    await c.post(`/listings/${l._id}?_method=DELETE`, {});
    assert.equal(await Listing.countDocuments({ _id: l._id }), 0);
    assert.equal(await Review.countDocuments({ listing: l._id }), 0);
    assert.equal(await Booking.countDocuments({ listing: l._id }), 0);
    assert.equal(await BookingNight.countDocuments({ listing: l._id }), 0);
    assert.equal((await User.findById(guest._id)).favourites.length, 0);
    assert.ok(files.every((f) => !fs.existsSync(f)), "uploaded files are removed");
    assert.equal((await gc.get(`/listings/${l._id}`)).status, 404);
});

test("legacy listings with only the old single `image` field still render and edit (no data loss)", async (t) => {
    if (h.skip(t)) return;
    const { Listing } = h.models();
    const { u, c } = await mine("legacy_owner");
    const l = await h.listing(u, { title: "Legacy listing" }); // created with `image` only, images = []
    assert.equal(l.images.length, 0);
    assert.match((await c.get(`/listings/${l._id}`)).text, /gallery-cell is-main/);
    const edit = (await c.get(`/listings/${l._id}/edit`)).text;
    assert.match(edit, /Current photo 1/);
    const r = await c.postForm(`/listings/${l._id}?_method=PUT`, form({ ...fields(), "listing[title]": "Legacy listing v2" }));
    assert.equal(r.status, 302);
    const after = await Listing.findById(l._id);
    assert.equal(after.title, "Legacy listing v2");
    assert.equal(after.images.length, 1, "the old image was migrated into the gallery");
    assert.equal(after.images[0].url, l.image.url);
});

test("currency switcher: prices are converted for display, bookings keep their own currency", async (t) => {
    if (h.skip(t)) return;
    const owner = await h.user({ username: "cur_owner" });
    const l = await h.listing(owner, { title: "Currency stay", price: 8800, currency: "INR" });
    const c = h.client();
    const inr = (await c.get("/listings")).text;
    assert.match(inr, /Currency stay[^]*?₹8,800/);
    assert.match(inr, /Currency: INR/);

    let r = await c.get("/currency/USD", { referer: `${c.base}/listings?category=Beach` });
    assert.equal(r.status, 302);
    assert.equal(r.location, "/listings?category=Beach");
    const usd = (await c.get("/listings")).text;
    assert.match(usd, /Currency stay[^]*?\$100/); // 8800 INR at the fallback rate of 88
    assert.match(usd, /Currency: USD/);
    const detail = (await c.get(`/listings/${l._id}`)).text;
    assert.match(detail, /Listed at ₹8,800/);
    assert.match(detail, /data-currency="USD"/);

    assert.equal((await c.get("/currency/EUR")).status, 302);
    assert.match((await c.get("/listings")).text, /Currency stay[^]*?€92/);
    assert.equal((await c.get("/currency/BTC")).status, 404);
    assert.equal((await c.get("/currency/usd%27%3Balert(1)")).status, 404);
    // a tampered cookie falls back to INR rather than breaking the page
    const t2 = h.client();
    t2.jar.cur = "XXX";
    assert.match((await t2.get("/listings")).text, /Currency: INR/);
    // redirect target can't be hijacked
    r = await h.client().get("/currency/USD?next=//evil.com", { referer: "https://evil.com/" });
    assert.equal(r.location, "/listings");
});
