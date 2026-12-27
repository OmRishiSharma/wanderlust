export const money = (amount, currency = "INR") =>
    new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);

export const date = (value) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// [1,2,11,12] -> "Nov to Feb"; separate seasons are joined with commas.
export function monthRanges(months = []) {
    const set = new Set(months);
    if (set.size === 12) return "All year";
    const short = (m) => MONTHS[m - 1].slice(0, 3);
    return [...set]
        .sort((a, b) => a - b)
        .filter((m) => !set.has(((m + 10) % 12) + 1)) // first month of each run
        .map((start) => {
            let end = start;
            while (set.has((end % 12) + 1)) end = (end % 12) + 1;
            return end === start ? short(start) : `${short(start)} to ${short(end)}`;
        })
        .join(", ");
}

// Wikimedia only serves a fixed set of thumbnail widths.
const WIKIMEDIA_WIDTHS = [330, 500, 960, 1280];

// Ask the photo host for the width we need; other hosts are returned unchanged.
export function sized(url, width) {
    if (/^https:\/\/(thumb|upload)\.wikimedia\.org\//.test(url || "")) {
        const step = WIKIMEDIA_WIDTHS.find((w) => w >= width) || WIKIMEDIA_WIDTHS.at(-1);
        return url.replace(/\/\d+px-/, `/${step}px-`);
    }
    if (!url || !url.startsWith("https://images.unsplash.com/")) return url;
    const u = new URL(url);
    u.searchParams.set("w", width);
    u.searchParams.set("auto", "format");
    u.searchParams.set("fit", "crop");
    return u.toString();
}
