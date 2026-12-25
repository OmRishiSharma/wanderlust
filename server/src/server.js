const config = require("./config");
const { connect, mongoose } = require("./db/connection");

const LOCAL_URL = "mongodb://127.0.0.1:27017/wanderlust";

async function connectWithFallback() {
    try {
        await connect();
        console.log("Connected to MongoDB (" + (config.mongoUrl.includes("mongodb+srv") ? "Atlas" : "local") + ")");
    } catch (err) {
        // Convenience for local development only. Never silently switch databases in production.
        if (config.isProd || config.mongoUrl === LOCAL_URL) throw err;
        console.warn(`MongoDB connection failed (${err.message}). Falling back to local MongoDB…`);
        config.mongoUrl = LOCAL_URL;
        await mongoose.disconnect().catch(() => {});
        global.__wanderlustMongo.promise = null;
        await connect();
        console.log("Connected to local MongoDB (fallback)");
    }
}

async function start() {
    await connectWithFallback();
    const app = require("./app"); // loaded after the DB URL is final (session store reuses this connection)

    const server = app.listen(config.port, () => {
        console.log(`Wanderlust running on http://localhost:${config.port} (${config.env})`);
    });

    require("./realtime").attach(server, app.get("sessions"));

    const shutdown = (signal) => {
        console.log(`${signal} received, shutting down…`);
        require("./realtime").close(); // open connections would keep the server waiting
        server.close(async () => {
            await mongoose.disconnect();
            process.exit(0);
        });
        setTimeout(() => process.exit(1), 10000).unref();
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
}

start().catch((err) => {
    console.error("Failed to start:", err.message);
    process.exit(1);
});
