const users = require("./users.service");
const ExpressError = require("../../utils/ExpressError");
const currency = require("../../services/currency");
const { uploadsEnabled } = require("../../services/storage");
const { safeNext, refererPath } = require("../../utils/url");

module.exports.profile = async (req, res) => {
    const listingCount = await users.countListings(req.user._id);
    res.render("auth/profile", { title: "Your profile", listingCount, uploadsEnabled, noindex: true });
};

module.exports.updateProfile = async (req, res) => {
    await users.updateProfile(req.user._id, req.body, req.file);
    req.flash("success", "Profile updated.");
    res.redirect("/profile");
};

module.exports.favourites = async (req, res) => {
    const listings = await users.listFavourites(req.user._id);
    res.render("listings/favourites", {
        title: "Your favourites",
        noindex: true,
        listings,
        favourites: listings.map((l) => String(l._id)),
    });
};

module.exports.toggleFavourite = async (req, res) => {
    const saved = await users.toggleFavourite(req.user, req.params.id);
    const wantsJson = req.xhr || (req.get("accept") || "").includes("application/json");
    if (wantsJson) return res.json({ saved });
    req.flash("success", saved ? "Saved to your favourites." : "Removed from favourites.");
    res.redirect(refererPath(req, "/listings"));
};

// Currency switcher (stored in a cookie).
module.exports.setCurrency = (req, res) => {
    const code = String(req.params.code || "").toUpperCase();
    if (!currency.SUPPORTED.includes(code)) throw new ExpressError(404, "Unsupported currency.");
    res.cookie("cur", code, { maxAge: 365 * 24 * 60 * 60 * 1000, sameSite: "lax", secure: req.secure, httpOnly: false, path: "/" });
    res.redirect(safeNext(req.query.next, refererPath(req, "/listings")));
};
