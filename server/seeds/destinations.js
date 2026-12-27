// Destination guide content. Safe to run against a real database: it only adds the
// destinations that are missing (matched by slug); existing ones, including admin edits, are kept.   npm run seed:destinations
const { connect, mongoose } = require("../src/db/connection");
const Destination = require("../src/modules/destinations/destination.model");
const DETAILS = require("./destinationDetails");
const MORE = require("./morePlaces");

const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1600&q=70`;

// [name, country, region, photo, [lng, lat], tags, bestMonths, avgDailyCost (INR, rough estimate), description,
//  [[attraction, note, lng, lat], ...]]
const DATA = [
    ["Kyoto", "Japan", "Asia", "1493976040374-85c8e12f0c0e", [135.768, 35.012], ["culture", "city"], [3, 4, 10, 11], 11000,
        "Temple gardens, wooden townhouses and quiet lanes. Kyoto rewards early mornings and unhurried walking.",
        [["Fushimi Inari Shrine", "Thousands of vermilion gates up a wooded hill", 135.773, 34.967], ["Kiyomizu-dera", "Hillside temple with a wide wooden stage", 135.785, 34.995], ["Arashiyama Bamboo Grove", "Go at dawn, before the crowds", 135.672, 35.017], ["Gion", "Old teahouse district, best at dusk", 135.775, 35.004], ["Kinkaku-ji", "The Golden Pavilion over its pond", 135.729, 35.039], ["Nishiki Market", "Five blocks of food stalls", 135.765, 35.005]]],
    ["Santorini", "Greece", "Europe", "1570077188670-e3a8d69ac5ff", [25.432, 36.393], ["beach", "romantic"], [5, 6, 9, 10], 16000,
        "Whitewashed villages on the rim of a drowned volcano, with long sunsets over the caldera.",
        [["Oia", "Blue domes and the famous sunset", 25.376, 36.462], ["Fira to Oia walk", "A caldera-edge path of about three hours", 25.431, 36.42], ["Akrotiri", "A Bronze Age town preserved in ash", 25.404, 36.352], ["Red Beach", "Rust-coloured cliffs above dark sand", 25.394, 36.349], ["Pyrgos", "Quieter hill village with wide views", 25.45, 36.383]]],
    ["Bali", "Indonesia", "Asia", "1537996194471-e657df975ab4", [115.189, -8.409], ["beach", "nature", "culture"], [4, 5, 6, 7, 8, 9], 6000,
        "Rice terraces, lake temples and surf coasts, all on one island.",
        [["Ulun Danu Bratan", "A temple that seems to float on its lake", 115.167, -8.275], ["Tegalalang terraces", "Stepped rice fields near Ubud", 115.279, -8.433], ["Uluwatu Temple", "Clifftop temple with evening dance", 115.085, -8.829], ["Ubud Monkey Forest", "Shaded paths and old stone shrines", 115.261, -8.519], ["Nusa Penida", "Day boat to dramatic coastline", 115.544, -8.728]]],
    ["Zermatt", "Switzerland", "Europe", "1506905925346-21bda4d32df4", [7.749, 46.02], ["mountain", "nature"], [1, 2, 3, 7, 8, 9], 22000,
        "A car-free village under the Matterhorn: skiing in winter, high trails in summer.",
        [["Gornergrat railway", "Rack train to a ridge facing the glaciers", 7.785, 45.983], ["Five Lakes walk", "Matterhorn reflections on a clear day", 7.776, 46.012], ["Matterhorn Glacier Paradise", "Cable car to 3,883 m", 7.73, 45.938], ["Old village", "Timber barns raised on stone discs", 7.746, 46.019]]],
    ["Rome", "Italy", "Europe", "1552832230-c0197dd311b5", [12.496, 41.903], ["culture", "city", "food"], [4, 5, 9, 10], 13000,
        "Two and a half thousand years of building, still lived in, with very good food between the ruins.",
        [["Colosseum", "Book a timed entry", 12.492, 41.89], ["Roman Forum", "The old civic centre next door", 12.485, 41.892], ["Pantheon", "A concrete dome still open to the sky", 12.477, 41.899], ["Trevi Fountain", "Quietest early or late", 12.483, 41.901], ["Vatican Museums", "Allow half a day", 12.454, 41.906], ["Trastevere", "Dinner in narrow lanes", 12.467, 41.889]]],
    ["Goa", "India", "India", "1512343879784-a960bf40e7f2", [74.124, 15.299], ["beach", "food"], [11, 12, 1, 2], 4500,
        "Palm-backed beaches, Portuguese-era churches and long seafood lunches.",
        [["Palolem Beach", "A calm crescent in the south", 74.023, 15.01], ["Basilica of Bom Jesus", "Old Goa's best-known church", 73.911, 15.501], ["Fontainhas", "Painted Latin Quarter in Panaji", 73.831, 15.496], ["Dudhsagar Falls", "Best just after the monsoon", 74.314, 15.314], ["Fort Aguada", "Sea views from a 17th-century fort", 73.773, 15.493]]],
    ["Jaipur", "India", "India", "1477587458883-47145ed94245", [75.787, 26.912], ["culture", "city"], [10, 11, 12, 1, 2, 3], 4000,
        "The pink city: palaces, step wells and bazaars inside old walls.",
        [["Amber Fort", "Hilltop fort with mirrored halls", 75.851, 26.985], ["Hawa Mahal", "The honeycomb facade", 75.827, 26.924], ["City Palace", "Courtyards in the centre of town", 75.824, 26.926], ["Jantar Mantar", "Giant stone astronomical instruments", 75.825, 26.925], ["Nahargarh Fort", "Sunset over the city", 75.815, 26.937]]],
    ["Kerala", "India", "India", "1602216056096-3b40cc0c9944", [76.271, 9.931], ["nature", "beach"], [9, 10, 11, 12, 1, 2], 4500,
        "Slow boats through backwaters, tea hills inland and a long green coast.",
        [["Alleppey backwaters", "A night on a houseboat", 76.339, 9.498], ["Munnar", "Rolling tea estates", 77.06, 10.089], ["Fort Kochi", "Fishing nets and old warehouses", 76.242, 9.966], ["Periyar", "Forest and lake wildlife", 77.171, 9.463], ["Varkala", "Cliffs above the sea", 76.716, 8.738]]],
    ["Manali", "India", "India", "1626621341517-bbf3d9990a23", [77.189, 32.243], ["mountain", "adventure"], [3, 4, 5, 6, 12, 1], 3500,
        "A Himalayan base for snow, pine forest and high passes.",
        [["Solang Valley", "Snow sports and paragliding", 77.155, 32.317], ["Hadimba Temple", "Wooden temple in cedar forest", 77.181, 32.248], ["Old Manali", "Cafes across the river", 77.178, 32.256], ["Rohtang Pass", "Permit needed, weather permitting", 77.247, 32.372]]],
    ["Dubai", "United Arab Emirates", "Middle East", "1512453979798-5ea266f8880c", [55.271, 25.205], ["city", "luxury"], [11, 12, 1, 2, 3], 17000,
        "Towers, souks and desert within a short drive of each other.",
        [["Burj Khalifa", "Book the viewing deck ahead", 55.274, 25.197], ["Al Fahidi", "Old quarter of wind towers", 55.3, 25.264], ["Gold Souk", "Across the creek by abra", 55.298, 25.269], ["Desert safari", "Dunes at sunset", 55.65, 24.95]]],
    ["Paris", "France", "Europe", "1502602898657-3e91760cbb34", [2.352, 48.857], ["city", "culture", "romantic"], [4, 5, 6, 9, 10], 15000,
        "Museums, river walks and neighbourhood cafes.",
        [["Eiffel Tower", "Evenings are the best view from below", 2.294, 48.858], ["Louvre", "Pick a wing, not the whole museum", 2.338, 48.861], ["Montmartre", "Steps up to Sacre-Coeur", 2.343, 48.887], ["Musee d'Orsay", "Impressionists in a former station", 2.327, 48.86], ["Le Marais", "Old mansions and small shops", 2.362, 48.858]]],
    ["Maldives", "Maldives", "Asia", "1514282401047-d79a71a590e8", [73.509, 4.175], ["beach", "luxury", "romantic"], [12, 1, 2, 3, 4], 28000,
        "Low coral islands, clear lagoons and villas over the water.",
        [["House reef snorkelling", "Straight from the beach", 73.45, 4.25], ["Male", "A compact island capital", 73.509, 4.175], ["Sandbank picnic", "A strip of sand to yourselves", 73.4, 4.1], ["Night fishing", "A traditional dhoni trip", 73.55, 4.2]]],
    ["Iceland", "Iceland", "Europe", "1476610182048-b716b8518aae", [-21.942, 64.147], ["nature", "adventure"], [6, 7, 8, 9], 19000,
        "Waterfalls, lava fields and glaciers along one ring road.",
        [["Golden Circle", "Geysers, a rift valley and Gullfoss", -20.3, 64.313], ["Seljalandsfoss", "Walk behind the water", -19.989, 63.616], ["Reynisfjara", "Black sand and basalt; watch the waves", -19.044, 63.404], ["Jokulsarlon", "Icebergs in a glacier lagoon", -16.23, 64.048]]],
    ["Marrakech", "Morocco", "Africa", "1597212618440-806262de4f6b", [-7.981, 31.629], ["culture", "food", "city"], [3, 4, 5, 10, 11], 7000,
        "A walled medina of courtyards and markets, with the Atlas mountains behind.",
        [["Jemaa el-Fnaa", "The square comes alive at night", -7.989, 31.626], ["Majorelle Garden", "Cobalt walls and cacti", -8.003, 31.642], ["Bahia Palace", "Tiled 19th-century courtyards", -7.982, 31.621], ["Atlas day trip", "Berber villages and valleys", -7.86, 31.22]]],
    ["New York", "United States", "Americas", "1496442226666-8d4d0e62e6e9", [-74.006, 40.713], ["city", "food"], [4, 5, 9, 10, 12], 21000,
        "Dense, loud and endlessly walkable, neighbourhood by neighbourhood.",
        [["Central Park", "Start at the south end", -73.968, 40.782], ["The Met", "Give it an afternoon", -73.963, 40.779], ["Brooklyn Bridge", "Walk it toward Manhattan", -73.997, 40.706], ["High Line", "A park on an old railway", -74.005, 40.748], ["Times Square", "Once, at night", -73.985, 40.758]]],
    ["Machu Picchu", "Peru", "Americas", "1587595431973-160d0d94add1", [-72.545, -13.163], ["culture", "adventure", "mountain"], [5, 6, 7, 8, 9], 10000,
        "An Inca city on a ridge above the Urubamba, reached through the Sacred Valley.",
        [["The citadel", "Timed tickets sell out", -72.545, -13.163], ["Sun Gate", "A short climb for the classic view", -72.533, -13.17], ["Cusco", "Acclimatise here first", -71.967, -13.532], ["Ollantaytambo", "Terraced fortress town", -72.263, -13.258]]],
    ["Uluru", "Australia", "Oceania", "1529108190281-9a4f620bc2d8", [131.036, -25.344], ["nature", "culture"], [5, 6, 7, 8, 9], 14000,
        "A vast sandstone monolith in the red centre, sacred to the Anangu people.",
        [["Base walk", "About 10 km around the rock", 131.036, -25.344], ["Cultural Centre", "Anangu stories and art", 131.02, -25.352], ["Kata Tjuta", "Domes and gorge walks nearby", 130.733, -25.3], ["Sunrise viewing", "Colours change by the minute", 131.02, -25.36]]],
    ["Auckland", "New Zealand", "Oceania", "1507699622108-4be3abd695ad", [174.763, -36.848], ["city", "nature"], [12, 1, 2, 3], 13000,
        "A harbour city between two coasts, scattered with old volcanoes.",
        [["Sky Tower", "The whole isthmus at once", 174.762, -36.848], ["Waiheke Island", "Vineyards a ferry ride away", 175.1, -36.8], ["Mount Eden", "A grassy crater near the centre", 174.764, -36.877], ["Piha", "Black-sand surf beach", 174.47, -36.954]]],
];

DATA.push(...MORE.rows);

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function details(slug) {
    const x = DETAILS[slug];
    const [stay, food, transport, activities] = x.expenses;
    return {
        city: x.city,
        travelTips: x.tips,
        expenses: { stay, food, transport, activities },
        nearby: x.nearby.map(([name, note, lng, lat]) => ({ name, note, geometry: { type: "Point", coordinates: [lng, lat] } })),
    };
}

async function seedDestinations() {
    await Destination.init();
    await Destination.bulkWrite(
        DATA.map(([name, country, region, photoId, coordinates, tags, bestMonths, avgDailyCost, description, spots], i) => ({
            updateOne: {
                filter: { slug: slugify(name) },
                update: {
                    $setOnInsert: {
                        name, country, region, tags, bestMonths, avgDailyCost, description,
                        rank: i + 1,
                        ...details(slugify(name)),
                        currency: "INR",
                        images: [typeof photoId === "string" ? { url: photo(photoId) } : photoId], // newer rows carry their own credit
                        geometry: { type: "Point", coordinates },
                        attractions: spots.map(([title, note, lng, lat]) => ({ name: title, note, geometry: { type: "Point", coordinates: [lng, lat] } })),
                    },
                },
                upsert: true,
            },
        }))
    );
    // Destinations added by an earlier version get the newer details, only where a field is missing.
    await Destination.bulkWrite(
        DATA.flatMap(([name]) => {
            const slug = slugify(name);
            return Object.entries(details(slug)).map(([field, value]) => ({
                updateOne: { filter: { slug, [field + (field === "expenses" ? ".stay" : "")]: { $exists: false } }, update: { $set: { [field]: value } } },
            }));
        })
    );
    return DATA.length;
}

module.exports = { seedDestinations, DATA, unsplash: photo };

if (require.main === module) {
    (async () => {
        await connect();
        console.log(`Destination guide: ${await seedDestinations()} destinations present.`);
    })()
        .catch((err) => {
            console.error(err);
            process.exitCode = 1;
        })
        .finally(() => mongoose.disconnect());
}
