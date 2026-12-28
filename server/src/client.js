// Serves the built React app (client/dist) under /app. Until a build exists this does
// nothing; in development Vite serves the client itself (see client/vite.config.js).
const fs = require("fs");
const path = require("path");
const express = require("express");

const DIST = path.join(__dirname, "..", "..", "client", "dist");

function mount(app, dist = DIST) {
    const index = path.join(dist, "index.html");
    if (!fs.existsSync(index)) return;
    require("./modules/auth/auth.service").useReactScreens();
    app.locals.hasClient = true; // the server-rendered navbar then links to the new screens
    // Vite puts a content hash in asset file names, so they can be cached for good.
    app.use("/app/assets", express.static(path.join(dist, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }));
    app.use("/app", express.static(dist, { index: false }));
    // client-side routes (/app/login, /app/dashboard, ...) all load the same page
    app.get(/^\/app(\/.*)?$/, (req, res) => {
        if (req.path !== "/app/") res.set("X-Robots-Tag", "noindex"); // only the home page is for search engines
        res.set("Cache-Control", "no-cache");
        res.sendFile(index);
    });
}

module.exports = { mount };
