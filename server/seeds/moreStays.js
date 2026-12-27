// Sample stays for the newer destinations. Safe to run against a real database: a stay is only
// added when no listing with the same title exists. Nothing is changed or removed.   npm run seed:places
const { connect, mongoose } = require("../src/db/connection");
const User = require("../src/modules/users/user.model");
const Listing = require("../src/modules/listings/listing.model");
const C = require("./content");
const { data: baseListings } = require("./data");
const { rows } = require("./morePlaces");

const MAX_PER_HOST = 50;

// [title, destination, category, INR per night, max guests, description]
const STAYS = [
    ["Courtyard Homestay near the Taj", "Agra", "Unique", 3200, 4, "Rooms around a planted courtyard, with a rooftop where breakfast comes with a view towards the Taj Mahal."],
    ["Ghat-side Guesthouse in Varanasi", "Varanasi", "Unique", 2800, 3, "A restored house a few steps above the river. Early boat rides can be arranged from the door."],
    ["Lakeside Haveli Rooms in Udaipur", "Udaipur", "Luxury", 8500, 4, "Arched windows over the lake, hand-painted walls and a quiet terrace for dinner."],
    ["Riverbank Cottage in Rishikesh", "Rishikesh", "Cabin", 3000, 4, "A wooden cottage near the Ganges with a garden, yoga mats and forest walks close by."],
    ["Ladakhi Family Guesthouse in Leh", "Leh Ladakh", "Mountain", 3500, 5, "Thick-walled rooms, warm quilts and home-cooked thukpa, with mountain views from every window."],
    ["Tea Garden Cottage in Darjeeling", "Darjeeling", "Countryside", 4200, 4, "A small cottage among tea bushes with a fireplace and a clear-morning view of the high peaks."],
    ["Cedar Cabin in Shimla", "Shimla", "Cabin", 4000, 5, "A timber cabin below the ridge, surrounded by deodar trees."],
    ["Heritage Rooms in Old Amritsar", "Amritsar", "City", 2600, 3, "Simple, spotless rooms within walking distance of the Golden Temple and the best breakfast stalls."],
    ["Boulder View Homestay near Hampi", "Hampi", "Countryside", 2200, 4, "A farm stay facing paddy fields and granite hills, with bicycles to borrow."],
    ["Garden Bungalow in Mysuru", "Mysuru", "Villa", 5200, 6, "An airy bungalow with a veranda and mango trees, a short drive from the palace."],
    ["Beach Hut on Swaraj Dweep", "Andaman Islands", "Beach", 5500, 3, "A thatched hut a short walk from white sand, with snorkelling trips arranged on request."],
    ["Desert Courtyard in Jaisalmer", "Jaisalmer", "Unique", 3400, 4, "A sandstone house with carved balconies and a rooftop looking at the fort."],
    ["Hillview Apartment in Gangtok", "Gangtok", "City", 3000, 4, "A bright apartment above the town with a balcony towards the mountains."],
    ["Cloud Forest Cabin in Meghalaya", "Meghalaya", "Cabin", 3600, 4, "A bamboo-and-wood cabin where the clouds drift past the porch."],
    ["Nilgiri Cottage in Ooty", "Ooty", "Countryside", 3800, 5, "A stone cottage with a fireplace and a garden full of hydrangeas."],
    ["Compact City Flat in Tokyo", "Tokyo", "City", 9000, 2, "A well-planned flat near a train station, with everything within reach."],
    ["Canalside Loft in Bangkok", "Bangkok", "City", 4800, 3, "An open loft on a quiet canal, close to the river boats."],
    ["Old Quarter Apartment in Hanoi", "Hanoi", "City", 3800, 3, "A high-ceilinged apartment above a lively street, two blocks from the lake."],
    ["Bosphorus View Flat in Istanbul", "Istanbul", "City", 7500, 4, "A top-floor flat with ferries passing below the window."],
    ["Gothic Quarter Loft in Barcelona", "Barcelona", "City", 11000, 3, "Stone walls and tall shutters on a narrow medieval lane."],
    ["Lagoon Apartment in Venice", "Venice", "City", 14000, 4, "A canal-facing apartment away from the busiest bridges."],
    ["Vineyard Villa near Cape Town", "Cape Town", "Villa", 16000, 8, "A whitewashed villa among vines, with a pool and mountain views."],
    ["Lakeshore Chalet in Queenstown", "Queenstown", "Mountain", 18000, 6, "A warm chalet with wide windows over Lake Wakatipu."],
];

function documents() {
    const pool = {};
    for (const item of baseListings) (pool[item.title.match(/beach|island/i) ? "Beach" : item.title.match(/mountain|chalet|cabin|treehouse|cottage/i) ? "Cabin" : "City"] ||= []).push(item.image.url);
    const photosFor = (category, i) => {
        const set = pool[["Beach"].includes(category) ? "Beach" : ["Cabin", "Mountain", "Countryside"].includes(category) ? "Cabin" : "City"];
        return [0, 1, 2].map((k) => ({ url: set[(i + k) % set.length] }));
    };

    const near = Object.fromEntries(rows.map(([name, country, , , [lng, lat]]) => [name, { country, lng, lat }]));
    const own = STAYS.map(([title, place, category, price, maxGuests, description], i) => {
        const { country, lng, lat } = near[place];
        return { title, description, location: place, country, category, price, maxGuests, coords: [lng + 0.008, lat + 0.006], i };
    });
    const earlier = C.INDIA_LISTINGS.map((s, i) => ({ ...s, i: own.length + i }));

    return [...earlier, ...own].map((s) => {
        const images = photosFor(s.category, s.i);
        return {
            title: s.title, description: s.description, location: s.location, country: s.country, category: s.category,
            price: s.price, currency: "INR", maxGuests: s.maxGuests,
            amenities: C.AMENITIES_BY_CATEGORY[s.category].slice(0, 5),
            images, image: images[0],
            geometry: { type: "Point", coordinates: s.coords },
        };
    });
}

// Adds the missing stays, sharing them between the sample host accounts.
async function addStays() {
    const names = ["demo_host", "maya_travels", ...C.HOSTS.map((h) => h.username)];
    const hosts = await User.find({ username: { $in: names } }).select("_id").lean();
    if (!hosts.length) throw new Error("No sample host account found. Run the full seed on an empty database first.");
    const load = new Map();
    for (const h of hosts) load.set(h._id, await Listing.countDocuments({ owner: h._id }));

    let added = 0;
    for (const doc of documents()) {
        if (await Listing.exists({ title: doc.title })) continue;
        // dated in the past so they do not all jump to the top of "newest"
        const createdAt = new Date(Date.now() - (60 + added * 7) * 86400000);
        const [owner, count] = [...load].sort((a, b) => a[1] - b[1])[0];
        if (count >= MAX_PER_HOST) break;
        await Listing.create({ ...doc, owner, createdAt });
        load.set(owner, count + 1);
        added++;
    }
    return added;
}

module.exports = { addStays };

if (require.main === module) {
    (async () => {
        await connect();
        console.log(`Stays added: ${await addStays()}.`);
    })()
        .catch((err) => {
            console.error(err);
            process.exitCode = 1;
        })
        .finally(() => mongoose.disconnect());
}
