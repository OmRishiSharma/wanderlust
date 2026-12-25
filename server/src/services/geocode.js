// Coordinates for a listing's address, through the same queued, cached Nominatim client as the
// place search. Failures are not fatal: a listing without coordinates is just not on the map.
const config = require("../config");
const { getJson } = require("./external");

async function geocode(query) {
    if (config.isTest || !query) return null; // never hit the network from tests
    try {
        const params = new URLSearchParams({ format: "jsonv2", limit: "1", q: query });
        const [hit] = await getJson(`${config.travel.placesUrl}/search?${params}`, { label: "Geocoding", ttlMs: 24 * 60 * 60 * 1000, service: "places" });
        const coordinates = [Number(hit?.lon), Number(hit?.lat)];
        return coordinates.every(Number.isFinite) ? { type: "Point", coordinates } : null;
    } catch {
        return null;
    }
}

module.exports = { geocode };
