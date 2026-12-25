import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), "VITE_");
    const server = env.VITE_API_PROXY_TARGET || "http://localhost:8080";
    return {
        // The React app lives under /app; Express still serves every other page.
        base: "/app/",
        plugins: [react()],
        build: { assetsInlineLimit: 0 }, // the CSP does not allow data: fonts
        server: {
            port: 5173,
            // Everything outside /app (the API and the server-rendered pages) goes to Express,
            // so the browser sees one origin and session cookies just work.
            proxy: { "^/(?!app(/|$)).*": { target: server, ws: true } }, // ws: live trip updates
        },
        test: { environment: "jsdom", include: ["tests/**/*.test.{js,jsx}"], coverage: { include: ["src/**/*.{js,jsx}"] } },
    };
});
