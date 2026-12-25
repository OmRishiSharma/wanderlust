// Typo-tolerant "did you mean" suggestions (no external search service needed).
// Uses Damerau-Levenshtein distance, which counts a swapped pair ("goa" -> "gao") as one edit.

function distance(a, b) {
    a = a.toLowerCase();
    b = b.toLowerCase();
    if (a === b) return 0;
    const al = a.length;
    const bl = b.length;
    if (!al) return bl;
    if (!bl) return al;
    const d = Array.from({ length: al + 1 }, (_, i) => [i, ...new Array(bl).fill(0)]);
    for (let j = 1; j <= bl; j++) d[0][j] = j;
    for (let i = 1; i <= al; i++) {
        for (let j = 1; j <= bl; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
            }
        }
    }
    return d[al][bl];
}

// Returns up to `limit` vocabulary terms close to `term` (closest first).
function closest(term, vocabulary, limit = 3) {
    const t = String(term || "").trim().toLowerCase();
    if (t.length < 3) return [];
    const allowed = t.length <= 4 ? 1 : t.length <= 7 ? 2 : 3;
    const seen = new Set();
    return vocabulary
        .map((word) => ({ word, score: distanceWithPrefixBonus(t, word) }))
        .filter(({ word, score }) => score <= allowed && word.toLowerCase() !== t && !seen.has(word.toLowerCase()) && seen.add(word.toLowerCase()))
        .sort((x, y) => x.score - y.score || x.word.localeCompare(y.word))
        .slice(0, limit)
        .map((x) => x.word);
}

// "tusc" should suggest "Tuscany": treat a prefix match as a near hit.
function distanceWithPrefixBonus(term, word) {
    const w = word.toLowerCase();
    if (w.startsWith(term) && term.length >= 3) return 1;
    return distance(term, w);
}

// Suggest corrections for each word of a multi-word query; returns the corrected
// whole query (or null when nothing changed / nothing close was found).
function didYouMean(query, vocabulary) {
    const words = String(query || "").trim().split(/\s+/).filter(Boolean);
    let changed = false;
    const fixed = words.map((w) => {
        const exact = vocabulary.some((v) => v.toLowerCase() === w.toLowerCase());
        if (exact) return w;
        const [best] = closest(w, vocabulary, 1);
        if (best) {
            changed = true;
            return best;
        }
        return w;
    });
    return changed ? fixed.join(" ") : null;
}

module.exports = { distance, closest, didYouMean };
