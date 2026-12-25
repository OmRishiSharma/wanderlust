// Image upload: Cloudinary when configured, otherwise local disk (server/public/uploads).
// On Vercel the filesystem is read-only, so uploads there REQUIRE Cloudinary.
const path = require("path");
const fs = require("fs/promises");
const crypto = require("crypto");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const config = require("../config");
const ExpressError = require("../utils/ExpressError");

const EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };
const UPLOAD_DIR = path.join(__dirname, "..", "..", "public", "uploads");
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 10;

// Uploads work with Cloudinary anywhere, or with local disk on a normal server.
const uploadsEnabled = config.cloudinary.enabled || !config.isVercel;

if (config.cloudinary.enabled) {
    cloudinary.config({
        cloud_name: config.cloudinary.cloudName,
        api_key: config.cloudinary.apiKey,
        api_secret: config.cloudinary.apiSecret,
        secure: true,
    });
}

// Never trust the client-declared MIME type: check the file's magic bytes.
function sniff(buf) {
    if (!buf || buf.length < 12) return null;
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
    if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
    if (buf.subarray(0, 4).toString("ascii") === "GIF8") return "image/gif";
    if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
    return null;
}

const parser = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_BYTES, files: MAX_FILES, fields: 60, fieldSize: 20 * 1024 },
    fileFilter: (req, file, cb) => {
        if (EXT[file.mimetype]) return cb(null, true);
        cb(new ExpressError(400, "Only JPG, PNG, WebP or GIF images are allowed."));
    },
});

const translate = (next) => (err) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") return next(new ExpressError(400, "Each image must be 5 MB or smaller."));
    if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
        return next(new ExpressError(400, `You can upload up to ${MAX_FILES} images.`));
    }
    next(err);
};

// Up to 10 listing photos in the "images" field.
const parseImages = (req, res, next) => parser.array("images", MAX_FILES)(req, res, translate(next));
// A single profile picture in the "avatar" field.
const parseAvatar = (req, res, next) => parser.single("avatar")(req, res, translate(next));

function uploadToCloudinary(buffer, options = {}) {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({ folder: "wanderlust", resource_type: "image", ...options }, (err, result) =>
            err ? reject(err) : resolve(result)
        );
        stream.end(buffer);
    });
}

// Saves an uploaded file and returns { url, filename }.
async function saveImage(file, options = {}) {
    if (!uploadsEnabled) {
        throw new ExpressError(
            503,
            "Photo uploads aren't configured on this deployment yet. Paste an image link instead."
        );
    }
    const real = sniff(file.buffer);
    if (!real) throw new ExpressError(400, `"${file.originalname}" doesn't look like a valid image.`);

    if (config.cloudinary.enabled) {
        const result = await uploadToCloudinary(file.buffer, options);
        return { url: result.secure_url, filename: result.public_id };
    }
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const filename = `${crypto.randomBytes(12).toString("hex")}${EXT[real]}`;
    await fs.writeFile(path.join(UPLOAD_DIR, filename), file.buffer);
    return { url: `/uploads/${filename}`, filename };
}

async function saveImages(files = []) {
    const saved = [];
    try {
        for (const f of files) saved.push(await saveImage(f));
    } catch (err) {
        await Promise.all(saved.map(removeImage)); // don't leave orphans when one file is bad
        throw err;
    }
    return saved;
}

// Best-effort removal of an image we stored earlier.
async function removeImage(image) {
    if (!image || !image.filename) return;
    try {
        if (config.cloudinary.enabled) await cloudinary.uploader.destroy(image.filename);
        else if (image.url && image.url.startsWith("/uploads/")) {
            await fs.unlink(path.join(UPLOAD_DIR, path.basename(image.filename)));
        }
    } catch {
        /* ignore */
    }
}

module.exports = { parseImages, parseAvatar, saveImage, saveImages, removeImage, sniff, uploadsEnabled, MAX_FILES };
