// Versioned JSON API used by the React client. Each module adds its router here.
const express = require("express");
const mongoose = require("mongoose");
const { ensureToken } = require("../middleware/csrf");

const router = express.Router();

router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

router.get("/health", (req, res) => res.json({ status: "ok", db: mongoose.connection.readyState === 1 }));
// Send the token back in the x-csrf-token header on every POST/PUT/PATCH/DELETE.
router.get("/csrf", (req, res) => res.json({ csrfToken: ensureToken(req) }));
router.use("/auth", require("../modules/auth/auth.api"));

module.exports = router;
