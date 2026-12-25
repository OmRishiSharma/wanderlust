const path = require("path");
// One .env at the repository root, whichever folder the process was started from.
require("dotenv").config({ quiet: true, path: path.resolve(__dirname, "../../../.env") });
const crypto = require("crypto");

const env = process.env.NODE_ENV || "development";
const isProd = env === "production";
const isTest = env === "test";

// The session secret must never be hard-coded. In production it is mandatory;
// in development we generate a throw-away one (sessions reset on restart).
let sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
    if (isProd) {
        throw new Error("SESSION_SECRET is required in production. Set it in your environment (see .env.example).");
    }
    sessionSecret = isTest ? "test-secret" : crypto.randomBytes(32).toString("hex");
    if (!isTest) console.warn("[config] SESSION_SECRET not set; using a temporary one (sessions reset on restart).");
}

const config = {
    env,
    isProd,
    isTest,
    isVercel: Boolean(process.env.VERCEL),
    // LOCAL_HTTP=1 lets you run the *production* build over plain http://localhost (e.g. for Lighthouse):
    // it disables the https-only behaviours (secure cookies, upgrade-insecure-requests).
    localHttp: process.env.LOCAL_HTTP === "1",
    port: Number(process.env.PORT) || 8080,
    mongoUrl: process.env.MONGO_URL || "mongodb://127.0.0.1:27017/wanderlust",
    // Secrets can be rotated without logging everyone out: put the new one in
    // SESSION_SECRET and the old one in SESSION_SECRET_PREVIOUS (express-session
    // signs with the first and verifies against all).
    sessionSecrets: [sessionSecret, process.env.SESSION_SECRET_PREVIOUS].filter(Boolean),
    // Public site URL, no trailing slash, e.g. https://wanderlust-ashy-five.vercel.app
    baseUrl: (process.env.BASE_URL || "").replace(/\/+$/, ""),
    cloudinary: {
        cloudName: process.env.CLOUDINARY_CLOUD_NAME,
        apiKey: process.env.CLOUDINARY_API_KEY,
        apiSecret: process.env.CLOUDINARY_API_SECRET,
    },
    firebase: {
        apiKey: process.env.FIREBASE_API_KEY,
        authDomain: process.env.FIREBASE_AUTH_DOMAIN,
        projectId: process.env.FIREBASE_PROJECT_ID,
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
        messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
        appId: process.env.FIREBASE_APP_ID,
        measurementId: process.env.FIREBASE_MEASUREMENT_ID,
    },
    // WanderAI. Without a key the assistant runs in basic mode.
    ai: {
        apiKey: process.env.GEMINI_API_KEY,
        model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        // overridable only outside production, so tests can stand in for the provider
        baseUrl: (!isProd && process.env.GEMINI_BASE_URL) || "https://generativelanguage.googleapis.com",
        dailyRequests: Number(process.env.AI_DAILY_REQUESTS) || 40,
        globalDailyRequests: Number(process.env.AI_GLOBAL_DAILY_REQUESTS) || 500,
        dailyTokens: Number(process.env.AI_DAILY_TOKENS) || 200000,
        maxOutputTokens: 8192,
        timeoutMs: 30000,
        retries: 2,
        retryDelayMs: isTest ? 10 : 800,
    },
    // Free travel services (see modules/tools). Addresses are overridable only outside
    // production, so tests can stand in for them.
    travel: {
        ...Object.fromEntries(
            Object.entries({
                routingUrl: ["ROUTING_URL", "https://routing.openstreetmap.de"],
                weatherUrl: ["WEATHER_URL", "https://api.open-meteo.com"],
                wikiUrl: ["WIKI_URL", "https://en.wikipedia.org"],
                placesUrl: ["PLACES_URL", "https://nominatim.openstreetmap.org"],
                ratesUrl: ["RATES_URL", "https://open.er-api.com"],
            }).map(([key, [name, url]]) => [key, (!isProd && process.env[name]) || url])
        ),
        spacingMs: isTest ? 0 : 1100, // gap between calls to services that ask for one a second
    },
    mail: {
        resendApiKey: process.env.RESEND_API_KEY,
        from: process.env.MAIL_FROM || "Wanderlust <onboarding@resend.dev>",
    },
};

config.cloudinary.enabled = Boolean(config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret);
config.ai.enabled = Boolean(config.ai.apiKey);
config.firebase.enabled = Boolean(config.firebase.apiKey && config.firebase.projectId);

module.exports = config;
