const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const wrapAsync = require("../../utils/wrapAsync");
const listings = require("../listings/listings.controller");
const Listing = require("../listings/listing.model");
const { sitemapEntries } = require("../listings/listings.service");
const config = require("../../config");
const { baseUrl } = require("../../utils/url");

router.get("/", wrapAsync(listings.home));

router.get("/privacy", (req, res) =>
    res.render("pages/privacy", { title: "Privacy policy", description: "How Wanderlust handles your data." })
);
router.get("/terms", (req, res) =>
    res.render("pages/terms", { title: "Terms of use", description: "The rules for using Wanderlust." })
);

// Liveness probe for hosting platforms.
router.get("/healthz", (req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp || config.isTest ? 200 : 503).json({ status: dbUp ? "ok" : "degraded", db: dbUp });
});

// robots.txt and sitemap.xml always use the public https origin (BASE_URL, or the proxied host).
router.get("/robots.txt", (req, res) => {
    const base = baseUrl(req);
    res.type("text/plain").send(
        [
            "User-agent: *",
            "Allow: /",
            "Disallow: /trips",
            "Disallow: /favourites",
            "Disallow: /profile",
            "Disallow: /login",
            "Disallow: /signup",
            "Disallow: /forgot",
            "Disallow: /reset/",
            "Disallow: /api/",
            `Sitemap: ${base}/sitemap.xml`,
            "",
        ].join("\n")
    );
});

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

router.get(
    "/sitemap.xml",
    wrapAsync(async (req, res) => {
        const base = baseUrl(req);
        const items = await sitemapEntries();
        const urls = [
            `<url><loc>${xml(base)}/</loc></url>`,
            `<url><loc>${xml(base)}/listings</loc></url>`,
            ...Listing.CATEGORIES.map((c) => `<url><loc>${xml(base)}/listings?category=${encodeURIComponent(c)}</loc></url>`),
            ...items.map((l) => `<url><loc>${xml(base)}/listings/${l._id}</loc><lastmod>${l.updatedAt.toISOString()}</lastmod></url>`),
        ];
        res.type("application/xml").send(
            `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`
        );
    })
);

module.exports = router;
