// Vercel serverless entry point. The DB connection is cached across warm
// invocations (see db/connection.js) and the Express app is created once per
// container, so cold starts only pay for the first request.
const { connect } = require("../server/src/db/connection");

let app;

module.exports = async (req, res) => {
    try {
        await connect();
    } catch (err) {
        console.error("MongoDB connection error:", err.message);
        res.statusCode = 503;
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.end("Service temporarily unavailable. Please try again shortly.");
        return;
    }
    if (!app) app = require("../server/src/app");
    return app(req, res);
};
