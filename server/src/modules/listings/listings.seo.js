// schema.org structured data for listing pages.
const { absoluteUrl, baseUrl } = require("../../utils/url");
const { listingsUrl } = require("./search");

function websiteJsonLd(req) {
    const base = baseUrl(req); // no trailing slash
    return {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "Wanderlust",
        url: `${base}/`,
        potentialAction: {
            "@type": "SearchAction",
            target: { "@type": "EntryPoint", urlTemplate: `${base}/listings?q={search_term_string}` },
            "query-input": "required name=search_term_string",
        },
    };
}

function listingJsonLd(req, listing, gallery) {
    const url = absoluteUrl(req, `/listings/${listing._id}`);
    const lodging = {
        "@context": "https://schema.org",
        "@type": "LodgingBusiness",
        name: listing.title,
        description: listing.description.slice(0, 500),
        url,
        image: gallery.map((i) => i.url).filter((u) => /^https?:\/\//.test(u) || u.startsWith("/")).map((u) => (u.startsWith("/") ? absoluteUrl(req, u) : u)),
        address: { "@type": "PostalAddress", addressLocality: listing.location, addressCountry: listing.country },
        priceRange: `${listing.currency || "INR"} ${listing.price}`,
        amenityFeature: (listing.amenities || []).map((a) => ({ "@type": "LocationFeatureSpecification", name: a, value: true })),
        offers: {
            "@type": "Offer",
            price: listing.price,
            priceCurrency: listing.currency || "INR",
            availability: "https://schema.org/InStock",
            url,
        },
    };
    if (listing.geometry && listing.geometry.coordinates) {
        lodging.geo = { "@type": "GeoCoordinates", longitude: listing.geometry.coordinates[0], latitude: listing.geometry.coordinates[1] };
    }
    if (listing.reviewCount > 0) {
        lodging.aggregateRating = {
            "@type": "AggregateRating",
            ratingValue: listing.avgRating,
            reviewCount: listing.reviewCount,
            bestRating: 5,
            worstRating: 1,
        };
    }
    const breadcrumbs = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl(req, "/") },
            { "@type": "ListItem", position: 2, name: "Explore", item: absoluteUrl(req, "/listings") },
            { "@type": "ListItem", position: 3, name: listing.category, item: absoluteUrl(req, listingsUrl({ category: listing.category })) },
            { "@type": "ListItem", position: 4, name: listing.title, item: url },
        ],
    };
    return [lodging, breadcrumbs];
}

module.exports = { websiteJsonLd, listingJsonLd };
