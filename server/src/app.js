const path = require("path");
const express = require("express");
const { limitsOff } = require("./middleware/rateLimit");
const compression = require("compression");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const flash = require("connect-flash");
const passport = require("passport");

const config = require("./config");
const { connect } = require("./db/connection");
const currencyMiddleware = require("./middleware/currency");
const csrf = require("./middleware/csrf");
const sanitize = require("./middleware/sanitize");
const { notFound, errorHandler } = require("./middleware/errors");
const { absoluteUrl } = require("./utils/url");
const assets = require("./utils/assets");
const pagesRouter = require("./modules/web/pages.routes");
const listingsRouter = require("./modules/listings/listings.routes");
const authRouter = require("./modules/auth/auth.routes");
const usersRouter = require("./modules/users/users.routes");
const bookingsRouter = require("./modules/bookings/bookings.routes");
const listingsApiRouter = require("./modules/listings/listings.api");
const apiV1Router = require("./api/v1");
const client = require("./client");

const app = express();
Object.assign(app.locals, require("./utils/helpers"));
app.locals.asset = assets.asset;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.engine("ejs", ejsMate);
app.disable("x-powered-by");
// Vercel / Render / Heroku all terminate TLS at a proxy. Trusting one hop makes
// req.protocol "https" and req.ip the real client, so canonical URLs, secure
// cookies and rate limiting all behave.
app.set("trust proxy", 1);

// ---- Security + performance ----------------------------------------------------
app.use(
    helmet({
        contentSecurityPolicy: {
            useDefaults: true,
            directives: {
                "default-src": ["'self'"],
                // Google/Firebase scripts are only needed for "Continue with Google" on the auth pages.
                "script-src": ["'self'", "https://apis.google.com", "https://www.gstatic.com"],
                "script-src-attr": ["'none'"], // no inline event handlers anywhere
                "style-src": ["'self'"],
                "style-src-attr": ["'unsafe-inline'"], // style="--i:3" and Leaflet positioning
                "font-src": ["'self'"],
                "img-src": [
                    "'self'",
                    "data:",
                    "blob:",
                    "https://images.unsplash.com",
                    "https://plus.unsplash.com",
                    "https://res.cloudinary.com",
                    "https://thumb.wikimedia.org",
                    "https://upload.wikimedia.org",
                    "https://*.tile.openstreetmap.org",
                    "https://server.arcgisonline.com",
                    "https://*.googleusercontent.com",
                ],
                "connect-src": [
                    "'self'",
                    "https://identitytoolkit.googleapis.com",
                    "https://securetoken.googleapis.com",
                    "https://*.googleapis.com",
                    "https://*.firebaseio.com",
                ],
                "frame-src": ["'self'", "https://*.firebaseapp.com", "https://accounts.google.com"],
                "form-action": ["'self'"],
                "base-uri": ["'self'"],
                "frame-ancestors": ["'none'"],
                "object-src": ["'none'"],
                "upgrade-insecure-requests": config.isProd && !config.localHttp ? [] : null,
            },
        },
        // same-origin: our own pages can tell us where a visitor came from (login → back to the same page); other sites get nothing
        referrerPolicy: { policy: "same-origin" },
        crossOriginEmbedderPolicy: false,
        crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    })
);
app.use(compression());
// ---- Static files ------------------------------------------------------------------
// Assets referenced through asset() carry a content hash (?v=…), so they can be
// cached for a year and are re-downloaded automatically when the file changes.
const staticHeaders = (res, filePath) => {
    if (res.req && res.req.query && res.req.query.v) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    else if (config.isProd && /\.(woff2?|png|jpe?g|svg|webp|avif|ico)$/i.test(filePath)) res.setHeader("Cache-Control", "public, max-age=86400");
    else if (config.isProd) res.setHeader("Cache-Control", "public, max-age=3600");
};
app.use(express.static(path.join(__dirname, "..", "public"), { setHeaders: staticHeaders }));
// Leaflet + markercluster are vendored into public/vendor (committed) so they also
// work on Vercel, where node_modules isn't served statically.
client.mount(app); // the React app under /app, when it has been built

// Registered after the static files: only dynamic requests count towards the limit.
app.use(
    rateLimit({
        windowMs: 60 * 1000,
        limit: 300,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        skip: (req) => limitsOff() || req.path === "/healthz",
    })
);

// ---- Parsers + sessions ------------------------------------------------------------
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb", parameterLimit: 100, depth: 3 }));
app.use(methodOverride("_method"));
app.use(sanitize);

const sessions =
    session({
        name: "wanderlust.sid",
        secret: config.sessionSecrets,
        resave: false,
        saveUninitialized: false,
        store: config.isTest
            ? undefined
            : MongoStore.create({
                  // reuse the one cached connection instead of opening a second one
                  clientPromise: connect().then((m) => m.connection.getClient()),
                  ttl: 7 * 24 * 60 * 60,
                  touchAfter: 24 * 3600,
              }),
        cookie: {
            httpOnly: true,
            sameSite: "lax",
            secure: config.isProd && !config.localHttp,
            maxAge: 7 * 24 * 60 * 60 * 1000,
        },
    });
app.use(sessions);
app.set("sessions", sessions); // the live-update connection uses the same sign-in
app.use(flash());

require("./modules/auth/passport"); // registers the username-or-email strategy
app.use(passport.initialize());
app.use(passport.session());

// ---- Template locals ---------------------------------------------------------------
app.use((req, res, next) => {
    res.locals.currentUser = req.user || null;
    res.locals.firebaseConfig = config.firebase.enabled ? config.firebase : null;
    // reading flash messages writes to the session, so only do it when there are some
    res.locals.success = req.session.flash ? req.flash("success") : [];
    res.locals.error = req.session.flash ? req.flash("error") : [];
    res.locals.currentPath = req.path;
    res.locals.title = undefined;
    res.locals.description = "Discover and book unique stays around the world.";
    res.locals.ogImage = absoluteUrl(req, "/og-default.png");
    res.locals.canonical = absoluteUrl(req, req.path === "/" ? "/" : req.path);
    res.locals.noindex = false;
    res.locals.jsonLd = [];
    res.locals.relPrev = null;
    res.locals.relNext = null;
    next();
});
app.use(currencyMiddleware);
app.use(csrf);

// ---- Routes -------------------------------------------------------------------------
app.use("/", pagesRouter);
app.use("/listings", listingsRouter);
app.use("/api/v1", apiV1Router);
app.use("/api", listingsApiRouter);
app.use("/", authRouter);
app.use("/", usersRouter);
app.use("/", bookingsRouter);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
