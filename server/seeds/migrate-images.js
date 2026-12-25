// One-off, idempotent migration: copies each listing's legacy single `image` into the new
// `images[]` gallery (the cover stays in `image`). Nothing is deleted or overwritten.
//   npm run migrate:images
const { connect, mongoose } = require("../src/db/connection");

async function migrateImages(Listing) {
    let migrated = 0;
    let skipped = 0;
    for await (const l of Listing.find({ $or: [{ images: { $exists: false } }, { images: { $size: 0 } }] }).cursor()) {
        const cover = l.image && l.image.url;
        // The model's default placeholder isn't a real photo: leave the gallery empty for those.
        if (!cover || cover === Listing.DEFAULT_IMAGE) {
            skipped++;
            continue;
        }
        l.images = [{ url: cover, filename: l.image.filename }];
        await l.save();
        migrated++;
    }
    return { migrated, skipped };
}

module.exports = { migrateImages };

if (require.main === module) {
    (async () => {
        await connect();
        const Listing = require("../src/modules/listings/listing.model");
        const r = await migrateImages(Listing);
        console.log(`Image migration complete: ${r.migrated} listing(s) migrated, ${r.skipped} left as-is.`);
    })()
        .catch((err) => { console.error(err); process.exitCode = 1; })
        .finally(() => mongoose.disconnect());
}
