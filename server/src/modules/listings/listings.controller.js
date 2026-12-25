// HTML listing pages: parse the request, ask listings.service, render.
const Listing = require("./listing.model");
const listings = require("./listings.service");
const { websiteJsonLd, listingJsonLd } = require("./listings.seo");
const { parseListingQuery, listingsUrl, needsRedirect, stayQuery, SORT_LABELS } = require("./search");
const { paginate, pageWindow } = require("../../utils/pagination");
const { startOfTodayUTC, validateStay } = require("../bookings/booking.rules");
const { uploadsEnabled } = require("../../services/storage");
const { absoluteUrl } = require("../../utils/url");
const { imgSrc } = require("../../utils/images");

const PAGE_SIZE = 12;
const todayIso = () => startOfTodayUTC().toISOString().slice(0, 10);
const formOptions = () => ({
    categories: Listing.CATEGORIES,
    currencies: Listing.CURRENCIES,
    amenities: Listing.AMENITIES,
    uploadsEnabled,
    maxImages: Listing.MAX_IMAGES,
});

const toMarker = (l, money) => ({
    id: String(l._id),
    title: l.title,
    price: money(l.price, l.currency),
    image: l.image && l.image.url,
    location: `${l.location}, ${l.country}`,
    rating: l.reviewCount ? l.avgRating : null,
    coords: l.geometry.coordinates, // [lng, lat]
});

module.exports.home = async (req, res) => {
    const data = await listings.homeData();
    res.locals.jsonLd.push(websiteJsonLd(req));
    res.render("pages/home", {
        title: "Find your next stay",
        description: "Wanderlust is a place to discover and book unique stays around the world.",
        ...data,
        categories: Listing.CATEGORIES,
        today: todayIso(),
    });
};

// Search / filter / sort / paginate
module.exports.index = async (req, res) => {
    const { filter, sort, params, stay } = parseListingQuery(req.query);
    const dbFilter = await listings.availabilityFilter(filter, stay);

    const total = await listings.countMatching(dbFilter);
    const pg = paginate({ page: params.page || 1, limit: PAGE_SIZE, total });
    params.page = pg.page > 1 ? pg.page : "";

    // The URL must describe the content: bad/out-of-range/default values are 301-redirected to the normalised URL.
    if (needsRedirect(req.query, params)) return res.redirect(301, listingsUrl(params));

    const results = await listings.findPage(dbFilter, sort, pg.skip, PAGE_SIZE);
    const { suggestion, popular } = total === 0 ? await listings.emptySearchHelp(params.q) : { suggestion: null, popular: [] };
    const linkTo = (overrides = {}) => listingsUrl(params, overrides);

    // SEO: only the plain list and category pages are indexable; search/sort/price/date variants are not.
    res.locals.noindex = ["q", "minPrice", "maxPrice", "checkIn", "guests"].some((k) => params[k] !== "") || params.sort !== "newest";
    res.locals.canonical = absoluteUrl(req, listingsUrl(params));
    res.locals.relPrev = pg.hasPrev ? absoluteUrl(req, linkTo({ page: pg.page - 1 > 1 ? pg.page - 1 : "" })) : null;
    res.locals.relNext = pg.hasNext ? absoluteUrl(req, linkTo({ page: pg.page + 1 })) : null;

    res.render("listings/index", {
        title:
            (params.q ? `Search: ${params.q}` : params.category ? `${params.category} stays` : "Explore stays") +
            (pg.page > 1 ? ` (page ${pg.page})` : ""),
        description: "Browse and filter unique stays by location, category, dates and price.",
        listings: results,
        pg,
        pages: pageWindow(pg.page, pg.pages),
        params,
        activeFilters: ["q", "category", "minPrice", "maxPrice", "checkIn", "guests"].filter((k) => params[k] !== "").length,
        categories: Listing.CATEGORIES,
        sortLabels: SORT_LABELS,
        favourites: req.user ? (req.user.favourites || []).map(String) : [],
        suggestion,
        suggestionUrl: suggestion ? linkTo({ q: suggestion, page: "" }) : null,
        popular,
        stayQs: stayQuery(params),
        linkTo,
        today: todayIso(),
        mapParams: new URLSearchParams(linkTo({ page: "" }).split("?")[1] || "").toString(),
    });
};

// GET /api/listings/map?bbox=west,south,east,north&<same filters as /listings>
module.exports.mapMarkers = async (req, res) => {
    const { filter, stay } = parseListingQuery(req.query);
    const bbox = typeof req.query.bbox === "string" ? req.query.bbox : undefined;
    const { docs, truncated } = await listings.mapDocs(filter, stay, bbox);
    res.set("Cache-Control", "private, max-age=30");
    res.json({ markers: docs.map((l) => toMarker(l, res.locals.money)), truncated });
};

module.exports.newForm = (req, res) => {
    res.render("listings/new", { title: "Create a listing", ...formOptions(), listing: {} });
};

module.exports.show = async (req, res) => {
    const { upcoming, gallery, today, listing, ...view } = await listings.detail(req.params.id, req.user);
    const isAdmin = Boolean(req.user && req.user.role === "admin");

    // Dates/guests carried over from the search page pre-fill the booking box.
    const pre = validateStay({ checkIn: String(req.query.checkIn || ""), checkOut: String(req.query.checkOut || "") });
    const g = parseInt(req.query.guests, 10);
    const prefill = {
        checkIn: pre.error ? "" : String(req.query.checkIn),
        checkOut: pre.error ? "" : String(req.query.checkOut),
        guests: Number.isInteger(g) ? Math.min(Math.max(g, 1), listing.maxGuests) : 1,
    };

    res.locals.jsonLd.push(...listingJsonLd(req, listing, gallery));
    const cover = gallery[0] && gallery[0].url;

    res.render("listings/show", {
        ...view,
        title: listing.title,
        description: listing.description.slice(0, 155),
        ogImage: cover ? (cover.startsWith("/") ? absoluteUrl(req, cover) : imgSrc(cover, 1200)) : res.locals.ogImage,
        listing,
        gallery,
        booked: upcoming.map((b) => ({
            checkIn: b.checkIn.toISOString().slice(0, 10),
            checkOut: b.checkOut.toISOString().slice(0, 10),
        })),
        // only the host/admin sees who the upcoming guests are
        reservations: view.isOwner || isAdmin ? upcoming : [],
        isAdmin,
        prefill,
        today: today.toISOString().slice(0, 10),
    });
};

module.exports.create = async (req, res) => {
    const listing = await listings.create(req.body.listing, req.files || [], req.user._id);
    req.flash("success", "Your listing is live!");
    res.redirect(`/listings/${listing._id}`);
};

module.exports.editForm = async (req, res) => {
    const listing = await listings.findOrFail(req.params.id, { lean: true });
    res.render("listings/edit", {
        title: `Edit ${listing.title}`,
        ...formOptions(),
        existingImages: listings.existingImages(listing),
        listing,
    });
};

module.exports.update = async (req, res) => {
    const listing = await listings.update(req.params.id, req.body.listing, req.files || []);
    req.flash("success", "Listing updated.");
    res.redirect(`/listings/${listing._id}`);
};

module.exports.destroy = async (req, res) => {
    await listings.remove(req.params.id);
    req.flash("success", "Listing deleted.");
    res.redirect("/listings");
};
