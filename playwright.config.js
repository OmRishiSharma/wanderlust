const { defineConfig } = require("@playwright/test");
const { travelEnv } = require("./e2e/fake-travel");

const PORT = 8301;
const E2E_DB = process.env.E2E_MONGO_URL || "mongodb://127.0.0.1:27017/wanderlust_e2e";

module.exports = defineConfig({
    testDir: "./e2e",
    timeout: 60_000,
    workers: 1, // one shared, seeded database
    retries: 0,
    reporter: [["list"]],
    globalSetup: "./e2e/global-setup.js",
    use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", screenshot: "only-on-failure" },
    webServer: [
        { command: "node e2e/fake-gemini.js", port: 8302, reuseExistingServer: false, env: { PORT: "8302" } },
        { command: "node e2e/fake-travel.js", port: 8303, reuseExistingServer: false, env: { PORT: "8303" } },
        {
        command: "node server/src/server.js",
        port: PORT,
        timeout: 60_000,
        reuseExistingServer: false,
        env: {
            PORT: String(PORT), MONGO_URL: E2E_DB, SESSION_SECRET: "e2e-only-secret", NODE_ENV: "development",
            DISABLE_RATE_LIMIT: "1", RESEND_API_KEY: "", GEMINI_API_KEY: "e2e", GEMINI_BASE_URL: "http://localhost:8302",
            ...travelEnv("http://localhost:8303"),
        },
        },
    ],
});
