// Responsive image URLs. Remote hosts that support on-the-fly resizing (Unsplash,
// Cloudinary) get width-specific URLs + srcset; anything else is used as-is.
const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=800&q=60";
const DEFAULT_WIDTHS = [320, 480, 640, 960, 1280];
// Photographic quality: small thumbnails tolerate heavier compression
const qualityFor = (width) => (width <= 800 ? 60 : 72);
// Wikimedia only serves a fixed set of thumbnail widths.
const WIKIMEDIA_WIDTHS = [330, 500, 960, 1280];
const isWikimedia = (url) => typeof url === "string" && /^https:\/\/(thumb|upload)\.wikimedia\.org\//.test(url);

function resized(url, width) {
    if (!url || typeof url !== "string") return url;
    if (isWikimedia(url)) {
        const step = WIKIMEDIA_WIDTHS.find((w) => w >= width) || WIKIMEDIA_WIDTHS.at(-1);
        return url.replace(/\/\d+px-/, `/${step}px-`);
    }
    try {
        if (/^https:\/\/(images|plus)\.unsplash\.com\//.test(url)) {
            const u = new URL(url);
            u.searchParams.set("auto", "format"); // WebP/AVIF automatically when the browser supports it
            u.searchParams.set("fit", "crop");
            u.searchParams.set("w", String(width));
            u.searchParams.set("q", String(qualityFor(width)));
            u.searchParams.delete("h");
            return u.toString();
        }
        if (/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url) && !/\/upload\/[^/]*w_\d+/.test(url)) {
            return url.replace("/image/upload/", `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
        }
    } catch {
        /* fall through */
    }
    return url;
}

const canResize = (url) =>
    typeof url === "string" && (/^https:\/\/(images|plus)\.unsplash\.com\//.test(url) || /^https:\/\/res\.cloudinary\.com\//.test(url));

const imgSrc = (url, width = 800) => resized(url, width);

// srcset="…w=320 320w, …w=480 480w, …" or "" if the host can't resize
const imgSrcset = (url, widths = DEFAULT_WIDTHS) => {
    if (isWikimedia(url)) return WIKIMEDIA_WIDTHS.map((w) => `${resized(url, w)} ${w}w`).join(", ");
    return canResize(url) ? widths.map((w) => `${resized(url, w)} ${w}w`).join(", ") : "";
};

module.exports = { imgSrc, imgSrcset, resized, FALLBACK_IMAGE, canResize };
