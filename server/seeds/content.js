// Static seed content: hosts, guests, realistic prices, extra Indian stays and review phrases.

// Realistic nightly price (in the listing's own currency) for each stay in data.js.
const PRICES = {
    "Cozy Beachfront Cottage": [280, "USD"],
    "Modern Loft in Downtown": [240, "USD"],
    "Mountain Retreat": [320, "USD"],
    "Historic Villa in Tuscany": [360, "EUR"],
    "Secluded Treehouse Getaway": [150, "USD"],
    "Beachfront Paradise": [210, "USD"],
    "Rustic Cabin by the Lake": [190, "USD"],
    "Luxury Penthouse with City Views": [520, "USD"],
    "Ski-In/Ski-Out Chalet": [650, "EUR"],
    "Safari Lodge in the Serengeti": [480, "USD"],
    "Historic Canal House": [310, "EUR"],
    "Private Island Retreat": [900, "USD"],
    "Charming Cottage in the Cotswolds": [170, "EUR"],
    "Historic Brownstone in Boston": [260, "USD"],
    "Beachfront Bungalow in Bali": [120, "USD"],
    "Mountain View Cabin in Banff": [230, "USD"],
    "Art Deco Apartment in Miami": [200, "USD"],
    "Tropical Villa in Phuket": [310, "USD"],
    "Historic Castle in Scotland": [780, "EUR"],
    "Desert Oasis in Dubai": [420, "USD"],
    "Rustic Log Cabin in Montana": [175, "USD"],
    "Beachfront Villa in Greece": [540, "EUR"],
    "Eco-Friendly Treehouse Retreat": [140, "USD"],
    "Historic Cottage in Charleston": [185, "USD"],
    "Modern Apartment in Tokyo": [135, "USD"],
    "Lakefront Cabin in New Hampshire": [165, "USD"],
    "Luxury Villa in the Maldives": [1200, "USD"],
    "Ski Chalet in Aspen": [480, "USD"],
    "Secluded Beach House in Costa Rica": [260, "USD"],
};

const AMENITIES_BY_CATEGORY = {
    Beach: ["Wi-Fi", "Beach access", "Kitchen", "Air conditioning", "Balcony", "Parking"],
    Mountain: ["Wi-Fi", "Heating", "Fireplace", "Kitchen", "Hot tub", "Parking"],
    City: ["Wi-Fi", "Air conditioning", "Workspace", "Kitchen", "Washer", "TV"],
    Villa: ["Wi-Fi", "Pool", "Air conditioning", "Kitchen", "Garden", "Parking", "Breakfast included"],
    Cabin: ["Wi-Fi", "Fireplace", "Heating", "Kitchen", "Pet friendly", "Parking"],
    Countryside: ["Wi-Fi", "Garden", "Kitchen", "Parking", "Pet friendly", "Fireplace"],
    Luxury: ["Wi-Fi", "Pool", "Hot tub", "Breakfast included", "Air conditioning", "Balcony", "Parking", "Workspace"],
    Unique: ["Wi-Fi", "Kitchen", "Balcony", "Garden", "Breakfast included", "Air conditioning"],
};

// Stays in India (priced in INR) with known coordinates, so seeding needs no geocoding.
const INDIA_LISTINGS = [
    {
        title: "Palm-Fringed Villa in North Goa",
        description: "A whitewashed Portuguese-style villa ten minutes from Candolim beach, with a private pool, a shaded veranda and a cook who makes a legendary fish curry. Scooters can be arranged; the nearest shacks are a short walk away.",
        location: "Candolim, Goa", country: "India", category: "Beach", price: 9500, maxGuests: 8, coords: [73.762, 15.518], like: "Beach",
    },
    {
        title: "Heritage Haveli in the Pink City",
        description: "Stay inside a 150-year-old haveli with hand-painted ceilings, a marble courtyard and a rooftop view of the Hawa Mahal. Breakfast is served on the terrace each morning. The bazaars start at the front gate.",
        location: "Jaipur, Rajasthan", country: "India", category: "Unique", price: 6800, maxGuests: 4, coords: [75.8267, 26.9239], like: "Unique",
    },
    {
        title: "Pine Cabin above Manali",
        description: "A warm wooden cabin tucked among deodar pines with a wood stove, a deck facing the snow peaks and the Beas river audible from the bedroom. Ideal as a base for treks and quiet evenings.",
        location: "Manali, Himachal Pradesh", country: "India", category: "Cabin", price: 4200, maxGuests: 4, coords: [77.1887, 32.2396], like: "Cabin",
    },
    {
        title: "Backwater Houseboat in Alleppey",
        description: "A traditional kettuvallam houseboat with two air-conditioned bedrooms and a crew who cook Kerala meals on board. Drift through the backwaters by day and moor beside paddy fields at sunset.",
        location: "Alleppey, Kerala", country: "India", category: "Unique", price: 7500, maxGuests: 4, coords: [76.3388, 9.4981], like: "Unique",
    },
    {
        title: "Lakeview Suite in Udaipur",
        description: "A palace-style suite overlooking Lake Pichola, with carved balconies, a clawfoot tub and a private dining nook. Sunset boat rides depart from the jetty below.",
        location: "Udaipur, Rajasthan", country: "India", category: "Luxury", price: 12000, maxGuests: 3, coords: [73.6797, 24.5764], like: "Luxury",
    },
    {
        title: "Himalayan Retreat in Rishikesh",
        description: "A calm stone-and-timber retreat above the Ganges with a yoga deck, sunrise views and trails that start at the door. Rafting and the evening aarti at Triveni Ghat are both a short drive away.",
        location: "Rishikesh, Uttarakhand", country: "India", category: "Mountain", price: 3800, maxGuests: 5, coords: [78.2676, 30.0869], like: "Mountain",
    },
    {
        title: "Sea-Facing Apartment in Mumbai",
        description: "A bright two-bedroom apartment on Marine Drive's quieter end: sea breeze, city lights from the balcony and a ten-minute walk to the Gateway. Good for work trips and weekend wandering.",
        location: "Mumbai, Maharashtra", country: "India", category: "City", price: 8900, maxGuests: 4, coords: [72.8777, 19.076], like: "City",
    },
    {
        title: "Tea Estate Bungalow in Munnar",
        description: "A 1920s planter's bungalow set among rolling tea gardens, with a fireplace, a library and mornings that begin with mist and fresh chai. Estate walks and a small factory tour are included.",
        location: "Munnar, Kerala", country: "India", category: "Countryside", price: 5600, maxGuests: 6, coords: [77.0595, 10.0889], like: "Countryside",
    },
];

// Hosts: varied names, bios and join dates (no more "demo_host" everywhere).
const HOSTS = [
    { username: "priya.sharma", displayName: "Priya Sharma", joined: "2022-03-14", bio: "Architect turned host. I restore old homes and love sharing the hidden corners of my city." },
    { username: "marcus_t", displayName: "Marcus Tan", joined: "2021-09-02", bio: "Travel photographer. My places are built for slow mornings and big views." },
    { username: "elena.rossi", displayName: "Elena Rossi", joined: "2020-05-21", bio: "Born in Florence, hosting since 2020. Ask me for a trattoria recommendation!" },
    { username: "sam_okafor", displayName: "Samuel Okafor", joined: "2019-11-08", bio: "Former safari guide and hospitality nerd. I love hosting people who want to see the world slowly." },
    { username: "hannah.berg", displayName: "Hannah Berg", joined: "2023-01-17", bio: "Skier, baker and proud owner of two cosy chalets. There's usually something in the oven." },
    { username: "diego_m", displayName: "Diego Morales", joined: "2021-02-26", bio: "Surf coach and beach-house host. Happy to point you to the best waves and the best tacos." },
    { username: "aarav.mehta", displayName: "Aarav Mehta", joined: "2022-08-09", bio: "Hosting across Rajasthan and Goa. Guests start as visitors and leave as friends." },
    { username: "lucy.ward", displayName: "Lucy Ward", joined: "2020-10-30", bio: "Cottage lover from the Cotswolds. Fresh scones are a house rule." },
];

// Guests who leave the reviews.
const GUESTS = [
    { username: "maya_travels", displayName: "Maya Fernandes", joined: "2022-06-11" },
    { username: "arjun.k", displayName: "Arjun Kapoor", joined: "2023-02-03" },
    { username: "liam_o", displayName: "Liam O'Connell", joined: "2021-12-19" },
    { username: "sofia_r", displayName: "Sofia Ramirez", joined: "2022-09-25" },
    { username: "nina_patel", displayName: "Nina Patel", joined: "2023-04-12" },
    { username: "kenji_s", displayName: "Kenji Sato", joined: "2021-07-30" },
    { username: "olivia.b", displayName: "Olivia Brooks", joined: "2023-08-08" },
    { username: "rahul_v", displayName: "Rahul Verma", joined: "2022-01-22" },
    { username: "chloe_m", displayName: "Chloé Martin", joined: "2023-05-16" },
    { username: "tomas_h", displayName: "Tomáš Havel", joined: "2021-10-04" },
    { username: "zara_k", displayName: "Zara Khan", joined: "2022-11-28" },
    { username: "ben_w", displayName: "Ben Walker", joined: "2023-03-09" },
    { username: "ananya.r", displayName: "Ananya Rao", joined: "2022-04-17" },
];

// ---- Review phrases (composed so no two reviews read the same) -----------------------------
const OPENERS_POS = [
    "We stayed for {n} nights and", "Spent a long weekend here and", "Came with friends and", "A last-minute booking that",
    "Travelled here for a family occasion and", "Honestly one of the best stays of our trip:", "Booked this on a whim and",
    "Our second visit, and", "Arrived tired after a long journey and", "Stayed here on our honeymoon and",
];
const OPENERS_MIX = ["Overall a good stay.", "Mostly lovely, with a couple of small niggles.", "A nice place, though not perfect.", "Decent value and a friendly host, but"];
const DETAILS = {
    Beach: [
        "waking up to the sound of the waves was the highlight", "the beach was a two-minute walk and never crowded",
        "the sunsets from the deck were unreal", "the outdoor shower and hammock became our favourite spots",
        "the sea breeze kept the place cool all day", "snorkelling right off the shore was a bonus",
    ],
    Mountain: [
        "the views from the window were worth the drive alone", "the fireplace made the evenings so cosy",
        "trailheads start practically at the door", "waking up above the clouds felt magical",
        "the hot drinks on the deck at sunrise were perfect", "the air up here is incredible",
    ],
    City: [
        "the location made everything easy to walk to", "the neighbourhood cafés were a delight",
        "the workspace was great for a couple of remote-working days", "the skyline from the window at night was gorgeous",
        "public transport was only two minutes away", "the bed was one of the most comfortable we have had",
    ],
    Villa: [
        "the pool was the centre of our days", "the garden was beautifully kept and so peaceful",
        "there was plenty of room for everyone to spread out", "the kitchen was well stocked for family dinners",
        "the terrace at dusk was where we spent every evening", "the house has so much character",
    ],
    Cabin: [
        "the wood stove and quiet were exactly what we needed", "we saw deer from the porch every morning",
        "the stargazing from the deck was spectacular", "it felt a million miles from anywhere",
        "the cabin is cosy, clean and thoughtfully equipped", "the lake was a short stroll away",
    ],
    Countryside: [
        "the walks from the front door were beautiful", "the garden and the birdsong were pure bliss",
        "the village pub was a lovely discovery nearby", "slow mornings with coffee on the lawn were perfect",
        "the home is full of charming details", "we barely used the car all week",
    ],
    Luxury: [
        "the attention to detail throughout was remarkable", "the views were simply staggering",
        "the bed linen and bathroom were hotel-level", "the private space made it feel truly special",
        "breakfast delivered each morning was a lovely touch", "everything felt effortless",
    ],
    Unique: [
        "it was unlike anywhere else we have ever stayed", "the character of the place is hard to describe",
        "the little local touches made it feel authentic", "we loved every quirky corner",
        "the setting was memorable from the first minute", "it made our trip feel like an adventure",
    ],
};
const CLOSERS_POS = [
    "The host was wonderfully responsive.", "Check-in was effortless.", "Would happily come back.", "Highly recommended.",
    "Great value for what you get.", "Spotlessly clean from start to finish.", "The host's tips were spot on.",
    "We left feeling properly rested.", "Already planning our return.", "Thank you for having us!",
];
const CONS = [
    "the Wi-Fi was patchy in the evenings", "it was noisier at night than we expected", "the hot water took a while to warm up",
    "the road up is a little rough", "the second bedroom is rather small", "the kitchen could use a few more utensils",
    "parking is tight on busy days", "the air conditioning was loud",
];

// ---- tiny deterministic PRNG so repeated seeding produces the same data ----------------------
function rng(seed) {
    let s = seed >>> 0;
    return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

module.exports = {
    PRICES, AMENITIES_BY_CATEGORY, INDIA_LISTINGS, HOSTS, GUESTS,
    OPENERS_POS, OPENERS_MIX, DETAILS, CLOSERS_POS, CONS, rng,
};
