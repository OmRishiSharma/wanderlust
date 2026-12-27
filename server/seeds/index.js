// Resets the database with realistic demo data:  npm run seed   (add --no-geocode to skip map lookups)
// WARNING: wipes listings, reviews, bookings and the seeded demo users in the target database.
const fs = require("fs");
const path = require("path");
const { connect, mongoose } = require("../src/db/connection");
const User = require("../src/modules/users/user.model");
const Listing = require("../src/modules/listings/listing.model");
const Review = require("../src/modules/reviews/review.model");
const Booking = require("../src/modules/bookings/booking.model");
const BookingNight = require("../src/modules/bookings/bookingNight.model");
const { createBooking } = require("../src/modules/bookings/bookings.service");
const { validateStay, startOfTodayUTC } = require("../src/modules/bookings/booking.rules");
const { geocode } = require("../src/services/geocode");
const { data: baseListings } = require("./data");
const C = require("./content");
const { seedDestinations } = require("./destinations");
const { addStays } = require("./moreStays");
const Destination = require("../src/modules/destinations/destination.model");
const DestinationReview = require("../src/modules/destinations/destinationReview.model");

// Sample opinions from the demo accounts, so ratings can be tried out. Never used by seed:destinations.
async function seedDestinationReviews(guests) {
    const NOTES = {
        5: "One of our favourite trips. We would go back tomorrow.",
        4: "Really enjoyed it. Plan the popular sights early in the day.",
        3: "Good to see once, though busier than we expected.",
    };
    await DestinationReview.deleteMany({});
    await DestinationReview.init();
    const places = await Destination.find().sort({ rank: 1 });
    for (const [i, place] of places.entries()) {
        await DestinationReview.insertMany(
            guests.slice(i % 4, (i % 4) + 1 + (i % 3)).map((guest, j) => {
                const rating = 5 - ((i + j) % 3);
                return { destination: place._id, author: guest._id, rating, comment: NOTES[rating] };
            })
        );
        await DestinationReview.refresh(place._id);
    }
}

const DEMO_PASSWORD = "Wanderlust#123";
const CACHE_FILE = path.join(__dirname, "geo-cache.json");
const skipGeocode = process.argv.includes("--no-geocode");
const DAY = 86400000;
const rand = C.rng(2026);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const shuffle = (arr) => [...arr].sort(() => rand() - 0.5);
const daysAgo = (n) => new Date(Date.now() - n * DAY);
const isoDay = (d) => d.toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function categorize(title) {
    const t = title.toLowerCase();
    if (/luxury/.test(t)) return "Luxury";
    if (/beach|island/.test(t)) return "Beach";
    if (/mountain|chalet|ski/.test(t)) return "Mountain";
    if (/cabin|treehouse|log/.test(t)) return "Cabin";
    if (/loft|penthouse|apartment|brownstone|canal/.test(t)) return "City";
    if (/villa/.test(t)) return "Villa";
    if (/cottage/.test(t)) return "Countryside";
    return "Unique";
}

const hostFor = (country, category, i) => {
    const byName = (u) => hostsByUsername[u];
    if (country === "India") return byName(i % 2 ? "priya.sharma" : "aarav.mehta");
    if (["Italy", "Greece"].includes(country)) return byName("elena.rossi");
    if (country === "Switzerland") return byName("hannah.berg");
    if (["United Kingdom", "Netherlands"].includes(country)) return byName("lucy.ward");
    if (["Tanzania", "United Arab Emirates", "Maldives"].includes(country)) return byName("sam_okafor");
    if (["Mexico", "Costa Rica"].includes(country)) return byName("diego_m");
    if (["Indonesia", "Thailand", "Japan", "Fiji"].includes(country)) return byName("marcus_t");
    return category === "Mountain" || category === "Cabin" ? byName("hannah.berg") : byName(i % 2 ? "marcus_t" : "diego_m");
};
let hostsByUsername = {};

// ---- review text --------------------------------------------------------------------------------
const usedReviewText = new Set();
function reviewText(category, rating, listing) {
    for (let attempt = 0; attempt < 40; attempt++) {
        let text;
        if (rating >= 4) {
            const opener = pick(C.OPENERS_POS).replace("{n}", String(2 + Math.floor(rand() * 5)));
            const d1 = pick(C.DETAILS[category] || C.DETAILS.Unique);
            text = `${opener} ${d1}. ${pick(C.CLOSERS_POS)}`;
            if (rand() < 0.5) text = text.replace(". ", `, and ${pick(C.DETAILS[category] || C.DETAILS.Unique)}. `);
        } else {
            text = `${pick(C.OPENERS_MIX)} ${pick(C.DETAILS[category] || C.DETAILS.Unique)}, but ${pick(C.CONS)}. ${rating === 3 ? "Still a pleasant place to stay." : "The host did try to help, though."}`;
        }
        text = text.replace(/^(\w)/, (m) => m.toUpperCase());
        const key = `${listing}:${text}`;
        if (!usedReviewText.has(text) && !usedReviewText.has(key)) {
            usedReviewText.add(text);
            return text;
        }
    }
    return `A lovely stay overall (${Math.floor(rand() * 1000)}).`; // practically unreachable
}

async function loadGeo() {
    try { return JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")); } catch { return {}; }
}

async function register(spec, extra = {}) {
    const user = new User({
        username: spec.username,
        email: `${spec.username.replace(/[^a-z0-9]/gi, "")}@wanderlust.demo`,
        displayName: spec.displayName,
        bio: spec.bio,
        emailVerified: spec.verified !== false,
        createdAt: new Date(`${spec.joined || "2023-01-01"}T10:00:00Z`),
        ...extra,
    });
    return User.register(user, DEMO_PASSWORD);
}

async function main() {
    await connect();
    console.log("Connected. Resetting data…");

    const demoNames = ["demo_guest", "demo_host", "maya_travels", ...C.HOSTS.map((h) => h.username), ...C.GUESTS.map((g) => g.username)];
    await Promise.all([Listing.deleteMany({}), Review.deleteMany({}), Booking.deleteMany({}), BookingNight.deleteMany({})]);
    await User.deleteMany({ username: { $in: demoNames } });
    await Promise.all([Listing.init(), BookingNight.init(), Review.init()]); // make sure unique/geo indexes exist before inserting

    // ---- people -----------------------------------------------------------------------------------
    const hosts = [];
    for (const h of C.HOSTS) hosts.push(await register(h));
    hostsByUsername = Object.fromEntries(hosts.map((u) => [u.username, u]));
    const guests = [];
    for (const g of C.GUESTS) guests.push(await register(g, { bio: undefined }));
    const demoGuest = await register({ username: "demo_guest", displayName: "Demo Guest", joined: isoDay(daysAgo(120)) });
    if (process.env.SEED_ADMIN_PASSWORD) {
        await User.deleteMany({ username: "admin" });
        await User.register(new User({ username: "admin", email: "admin@wanderlust.demo", role: "admin", emailVerified: true }), process.env.SEED_ADMIN_PASSWORD);
        console.log("Created admin user.");
    }

    // ---- listings ------------------------------------------------------------------------------------
    const geo = await loadGeo();
    const poolByCategory = {};
    for (const item of baseListings) {
        const c = categorize(item.title);
        (poolByCategory[c] ||= []).push(item.image.url);
    }
    const allImages = Object.values(poolByCategory).flat();
    const galleryFor = (own, category) => {
        const pool = shuffle((poolByCategory[category] || []).concat(allImages).filter((u) => u !== own));
        const count = 2 + Math.floor(rand() * 4); // 3–6 photos in total
        return [own, ...[...new Set(pool)].slice(0, count)];
    };

    const docs = [];
    for (let i = 0; i < baseListings.length; i++) {
        const item = baseListings[i];
        const category = categorize(item.title);
        const [price, currency] = C.PRICES[item.title] || [item.price, "USD"];
        const place = `${item.location}, ${item.country}`;
        let geometry = geo[place] || null;
        if (!geometry && !skipGeocode) {
            geometry = await geocode(place);
            if (geometry) geo[place] = geometry;
            await sleep(1100); // be polite to Nominatim (max 1 request/second)
            process.stdout.write(geometry ? "." : "x");
        }
        const images = galleryFor(item.image.url, category).map((url) => ({ url }));
        docs.push({
            title: item.title, description: item.description, location: item.location, country: item.country,
            category, price, currency,
            maxGuests: category === "Luxury" || category === "Villa" ? 8 : category === "City" ? 3 : 5,
            amenities: shuffle(C.AMENITIES_BY_CATEGORY[category]).slice(0, 4 + Math.floor(rand() * 3)),
            images, image: images[0],
            owner: hostFor(item.country, category, i)._id,
            createdAt: daysAgo(30 + Math.floor(rand() * 240)),
            ...(geometry ? { geometry } : {}),
        });
    }
    C.INDIA_LISTINGS.forEach((item, j) => {
        const own = shuffle(poolByCategory[item.like] || allImages)[0];
        const images = galleryFor(own, item.like).map((url) => ({ url }));
        docs.push({
            title: item.title, description: item.description, location: item.location, country: item.country,
            category: item.category, price: item.price, currency: "INR", maxGuests: item.maxGuests,
            amenities: shuffle(C.AMENITIES_BY_CATEGORY[item.category]).slice(0, 5),
            images, image: images[0],
            owner: hostFor("India", item.category, j)._id,
            createdAt: daysAgo(5 + j * 9),
            geometry: { type: "Point", coordinates: item.coords },
        });
    });
    if (!skipGeocode) { fs.writeFileSync(CACHE_FILE, JSON.stringify(geo, null, 2)); console.log(); }

    const listings = await Listing.insertMany(docs);
    console.log(`Inserted ${listings.length} listings.`);

    // ---- completed stays + the reviews written after them -------------------------------------------------
    let reviewCount = 0;
    for (const listing of listings) {
        const n = Math.floor(rand() * 7); // 0–6 reviews; a few listings stay "New"
        for (const author of shuffle(guests).slice(0, n)) {
            const rating = pick([5, 5, 5, 5, 4, 4, 4, 3, 3, 2]);
            const nights = 2 + Math.floor(rand() * 6);
            const checkOut = new Date(startOfTodayUTC().getTime() - (8 + Math.floor(rand() * 380)) * DAY);
            const checkIn = new Date(checkOut.getTime() - nights * DAY);
            await Booking.create({
                listing: listing._id, guest: author._id, checkIn, checkOut, nights, guests: 1 + Math.floor(rand() * listing.maxGuests),
                currency: listing.currency, pricePerNight: listing.price, totalPrice: nights * listing.price,
                status: "confirmed", createdAt: new Date(checkIn.getTime() - 20 * DAY),
            });
            await Review.create({
                rating, comment: reviewText(listing.category, rating, String(listing._id)), author: author._id, listing: listing._id,
                createdAt: new Date(checkOut.getTime() + (1 + Math.floor(rand() * 9)) * DAY),
            });
            reviewCount++;
        }
        await Review.refreshListingStats(listing._id);
    }
    console.log(`Inserted ${reviewCount} reviews (each backed by a completed stay).`);

    const fresh = await Listing.find(); // re-read: rating stats were updated above

    // ---- demo_guest: something to review, something upcoming, a few favourites ----------------------------------
    const reviewable = fresh.filter((l) => l.reviewCount < 3 && String(l.owner) !== String(demoGuest._id)).slice(0, 2);
    for (const [k, listing] of reviewable.entries()) {
        const checkOut = new Date(startOfTodayUTC().getTime() - (12 + k * 20) * DAY);
        const nights = 3;
        await Booking.create({
            listing: listing._id, guest: demoGuest._id, checkIn: new Date(checkOut.getTime() - nights * DAY), checkOut, nights, guests: 2,
            currency: listing.currency, pricePerNight: listing.price, totalPrice: nights * listing.price, status: "confirmed",
        });
    }
    // upcoming bookings through the real service, so night slots are created and availability search works
    const future = (a, b) => validateStay({ checkIn: isoDay(new Date(Date.now() + a * DAY)), checkOut: isoDay(new Date(Date.now() + b * DAY)) });
    const upcomingFor = shuffle(fresh.filter((l) => !reviewable.includes(l))).slice(0, 14);
    let upcoming = 0;
    for (const [k, listing] of upcomingFor.entries()) {
        const stay = future(10 + k * 4, 14 + k * 4);
        const who = k === 0 ? demoGuest : pick(guests);
        const r = await createBooking({ listing, guestId: who._id, stay, guests: 2 });
        if (r.booking) upcoming++;
    }
    await User.updateOne({ _id: demoGuest._id }, { $set: { favourites: shuffle(fresh).slice(0, 4).map((l) => l._id) } });
    console.log(`Created ${upcoming} upcoming bookings.`);

    console.log(`Added ${await addStays()} more stays.`);
    console.log(`Destination guide: ${await seedDestinations()} destinations.`);
    await seedDestinationReviews(guests);

    console.log("\nDemo accounts (password for all: " + DEMO_PASSWORD + ")");
    console.log("  guest: demo_guest   (has 2 completed stays to review, 1 upcoming trip, 4 favourites)");
    console.log("  hosts: " + C.HOSTS.map((h) => h.username).join(", "));
}

main()
    .catch((err) => { console.error(err); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
