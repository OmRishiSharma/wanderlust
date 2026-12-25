// Sights around a point, from Wikipedia's geographic search (text CC BY-SA; we link to it).
const config = require("../../config");
const { getJson } = require("../../services/external");

// articles about areas, bodies, transport, events or things that are gone are not somewhere to visit
const NOT_A_SIGHT = /\b(town|city|village|district|tehsil|taluk|suburb|neighbou?rhood|quarter|commune|arrondissement|municipality|capital|highway|road|street|avenue|station|airport|school|college|university|hospital|company|constituency|attack|bombing|massacre|disaster|election|organisation|organization|chamber of commerce|embassy|institute|association|federation|agency|exposition|world's fair|former|demolished|defunct)\b/i;
const MAX_RADIUS_M = 10000; // the service's own limit

async function sights(lat, lng, radiusKm) {
    const query = new URLSearchParams({
        action: "query",
        format: "json",
        generator: "geosearch",
        ggscoord: `${lat.toFixed(4)}|${lng.toFixed(4)}`,
        ggsradius: String(Math.min(radiusKm * 1000, MAX_RADIUS_M)),
        ggslimit: "50",
        prop: "coordinates|description",
        colimit: "50",
    });
    const data = await getJson(`${config.travel.wikiUrl}/w/api.php?${query}`, { label: "The nearby search", ttlMs: 24 * 60 * 60 * 1000 });
    return Object.values(data.query?.pages || {})
        .filter((p) => p.coordinates?.length && !NOT_A_SIGHT.test(`${p.title} ${p.description || ""}`))
        .sort((a, b) => a.index - b.index) // nearest first
        .slice(0, 20)
        .map((p) => ({
            name: p.title,
            about: p.description || "",
            coordinates: [p.coordinates[0].lon, p.coordinates[0].lat],
            url: `https://en.wikipedia.org/?curid=${p.pageid}`,
        }));
}

module.exports = { sights };
