// Attractions are edited as text, one per line: name | note | latitude | longitude
export const toLines = (attractions = []) => attractions.map((a) => [a.name, a.note, a.lat, a.lng].join(" | ")).join("\n");

export function parseAttractions(text) {
    return text
        .split("\n")
        .filter((line) => line.trim())
        .map((line, i) => {
            const [name, note = "", lat, lng] = line.split("|").map((s) => s.trim());
            if (!name || !lat || !lng || Number.isNaN(Number(lat)) || Number.isNaN(Number(lng))) {
                throw new Error(`Attraction line ${i + 1} needs: name | note | latitude | longitude`);
            }
            return { name, note, lat: Number(lat), lng: Number(lng) };
        });
}
