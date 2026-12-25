const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers/harness")("migration");
const { migrateImages } = require("../seeds/migrate-images");

test.before(h.start);
test.after(h.stop);

test("migrate-images moves the legacy image into images[] without data loss, and is idempotent", async (t) => {
    if (h.skip(t)) return;
    const { Listing } = h.models();
    const owner = await h.user();
    // Simulate pre-v1.1 documents: written straight to the collection (no `images` field at all).
    const raw = Listing.collection;
    const base = { description: "Legacy description text", location: "Goa", country: "India", price: 900, owner: owner._id, category: "Beach", maxGuests: 2, avgRating: 0, reviewCount: 0, createdAt: new Date(), updatedAt: new Date() };
    await raw.insertMany([
        { ...base, title: "Legacy A", image: { url: "https://images.unsplash.com/photo-1?w=800" } },
        { ...base, title: "Legacy B (hosted)", image: { url: "/uploads/abc.jpg", filename: "abc.jpg" } },
        { ...base, title: "Legacy C (default placeholder)", image: { url: Listing.DEFAULT_IMAGE } },
    ]);
    const first = await migrateImages(Listing);
    assert.deepEqual(first, { migrated: 2, skipped: 1 });
    const a = await Listing.findOne({ title: "Legacy A" });
    assert.deepEqual(a.images.map((i) => i.url), ["https://images.unsplash.com/photo-1?w=800"]);
    assert.equal(a.image.url, a.images[0].url);
    const b = await Listing.findOne({ title: /hosted/ });
    assert.equal(b.images[0].filename, "abc.jpg", "hosted file name is preserved so it can still be deleted later");
    assert.equal((await Listing.findOne({ title: /placeholder/ })).images.length, 0);
    // running it again changes nothing
    const second = await migrateImages(Listing);
    assert.deepEqual(second, { migrated: 0, skipped: 1 });
    assert.equal((await Listing.findOne({ title: "Legacy A" })).images.length, 1);
});
