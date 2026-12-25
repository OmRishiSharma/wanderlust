// Seeds a dedicated database before the browser tests run (never your real data).
const { execFileSync } = require("child_process");
const path = require("path");

module.exports = async () => {
    const url = process.env.E2E_MONGO_URL || "mongodb://127.0.0.1:27017/wanderlust_e2e";
    execFileSync(process.execPath, [path.join(__dirname, "..", "server", "seeds", "index.js"), "--no-geocode"], {
        env: { ...process.env, MONGO_URL: url, NODE_ENV: "development", SEED_ADMIN_PASSWORD: "Wanderlust#123" },
        stdio: "inherit",
    });
};
