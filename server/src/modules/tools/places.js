// Finds a place by name through Nominatim. Its policy: on request only (no search while
// typing), one request a second, cached.
const config = require("../../config");
const { getJson } = require("../../services/external");

async function search(q) {
    const query = new URLSearchParams({ format: "jsonv2", limit: "5", q });
    const data = await getJson(`${config.travel.placesUrl}/search?${query}`, { label: "The place search", ttlMs: 24 * 60 * 60 * 1000, service: "places" });
    return (Array.isArray(data) ? data : [])
        .map((hit) => ({ name: hit.name || String(hit.display_name).split(",")[0], address: hit.display_name, coordinates: [Number(hit.lon), Number(hit.lat)] }))
        .filter((p) => p.coordinates.every(Number.isFinite));
}

module.exports = { search };
