const mongoose = require("mongoose");
const { Schema } = mongoose;

const CATEGORIES = ["Beach", "Mountain", "City", "Villa", "Cabin", "Countryside", "Luxury", "Unique"];
const CURRENCIES = ["INR", "USD", "EUR"];
const AMENITIES = [
    "Wi-Fi", "Kitchen", "Pool", "Parking", "Air conditioning", "Heating", "Washer", "TV",
    "Pet friendly", "Workspace", "Hot tub", "Fireplace", "Beach access", "Balcony", "Breakfast included", "Garden",
];
const MAX_IMAGES = 10;
const DEFAULT_IMAGE =
    "https://images.unsplash.com/photo-1547699224-0924faf995c6?auto=format&fit=crop&w=1200&q=70";

const imageSchema = new Schema(
    {
        url: { type: String, required: true },
        filename: String, // set for images we host (Cloudinary public id / local file name)
        credit: String, // shown under the gallery when a photo's licence asks for it
        creditUrl: String,
    },
    { _id: false }
);

const listingSchema = new Schema(
    {
        title: { type: String, required: true, trim: true, maxlength: 120 },
        description: { type: String, required: true, trim: true, maxlength: 4000 },
        // `images` is the full gallery (1–10). `image` is always the cover (images[0]) and is
        // kept so cards, sitemaps and older code keep working without touching the array.
        image: {
            url: { type: String, default: DEFAULT_IMAGE },
            filename: String,
        },
        images: {
            type: [imageSchema],
            validate: [(v) => v.length <= MAX_IMAGES, `A listing can have at most ${MAX_IMAGES} images`],
            default: [],
        },
        price: { type: Number, required: true, min: 0 },
        currency: { type: String, enum: CURRENCIES, default: "INR" }, // the currency `price` is expressed in
        location: { type: String, required: true, trim: true },
        country: { type: String, required: true, trim: true },
        category: { type: String, enum: CATEGORIES, default: "Unique" },
        maxGuests: { type: Number, min: 1, max: 20, default: 4 },
        amenities: [{ type: String, enum: AMENITIES }],
        // GeoJSON point: [longitude, latitude]
        geometry: {
            type: { type: String, enum: ["Point"] },
            coordinates: { type: [Number], default: undefined },
        },
        owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
        // Denormalised from reviews so cards can show ratings without a join.
        avgRating: { type: Number, default: 0, min: 0, max: 5 },
        reviewCount: { type: Number, default: 0, min: 0 },
    },
    { timestamps: true }
);

// Keep the cover (`image`) in sync with the gallery.
listingSchema.pre("validate", function syncCover() {
    if (this.images && this.images.length) {
        this.image = { url: this.images[0].url, filename: this.images[0].filename };
    }
});

listingSchema.index({ category: 1, price: 1 });
listingSchema.index({ avgRating: -1, reviewCount: -1 });
listingSchema.index({ createdAt: -1, _id: -1 });
listingSchema.index({ owner: 1 });
listingSchema.index({ country: 1, avgRating: -1, reviewCount: -1 }); // stays shown on a destination
listingSchema.index({ geometry: "2dsphere" }, { sparse: true }); // map bounding-box queries

const Listing = mongoose.model("Listing", listingSchema);
Listing.CATEGORIES = CATEGORIES;
Listing.CURRENCIES = CURRENCIES;
Listing.AMENITIES = AMENITIES;
Listing.MAX_IMAGES = MAX_IMAGES;
Listing.DEFAULT_IMAGE = DEFAULT_IMAGE;
module.exports = Listing;
