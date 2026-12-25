const mongoose = require("mongoose");
const passportLocalMongoose = require("passport-local-mongoose");
const { Schema } = mongoose;
const OPTIONS = require("./preferences");

const pick = (key) => ({ type: String, enum: OPTIONS[key] });

const userSchema = new Schema(
    {
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        role: { type: String, enum: ["user", "admin"], default: "user" },
        displayName: { type: String, trim: true, maxlength: 60 },
        bio: { type: String, trim: true, maxlength: 500 },
        avatar: { url: String, filename: String },
        homeCity: { type: String, trim: true, maxlength: 60 },
        homeCountry: { type: String, trim: true, maxlength: 60 },
        phone: { type: String, trim: true, maxlength: 20 },
        preferences: {
            travelStyle: pick("travelStyle"),
            interests: [pick("interests")],
            pace: pick("pace"),
            budgetLevel: pick("budgetLevel"),
            dailyBudget: { type: Number, min: 0 },
            currency: pick("currency"),
            preferredDestinations: [{ type: Schema.Types.ObjectId, ref: "Destination" }],
        },
        suspended: { type: Boolean, default: false },
        // Sessions remember this number; raising it signs the account out everywhere.
        sessionVersion: { type: Number, default: 0 },
        // false for accounts that only use Google, until they set a password
        hasPassword: { type: Boolean, default: true },
        favourites: [{ type: Schema.Types.ObjectId, ref: "Listing" }],
        savedDestinations: [{ type: Schema.Types.ObjectId, ref: "Destination" }],

        // Email verification (optional: unverified users can still use the site).
        emailVerified: { type: Boolean, default: false },
        // Only SHA-256 hashes of one-time tokens are stored; the raw token lives only in the email link.
        verifyTokenHash: { type: String, select: false },
        verifyExpires: { type: Date, select: false },
        resetTokenHash: { type: String, select: false },
        resetExpires: { type: Date, select: false },
    },
    { timestamps: true }
);

userSchema.plugin(passportLocalMongoose.default || passportLocalMongoose, {
    usernameCaseInsensitive: true, // "Maya" and "maya" are the same account
    limitAttempts: true, // built-in lockout with exponentially growing delay
    maxAttempts: 8,
    unlockInterval: 60 * 1000, // first lock lasts ~1 min and grows with each further failure
    errorMessages: {
        UserExistsError: "That username is already taken.",
        IncorrectPasswordError: "Incorrect username or password.",
        IncorrectUsernameError: "Incorrect username or password.",
        TooManyAttemptsError: "Too many failed attempts. This account is temporarily locked. Try again in a few minutes or reset your password.",
        AttemptTooSoonError: "This account is temporarily locked after a wrong password. Wait a few seconds and try again.",
    },
});

userSchema.virtual("name").get(function name() {
    return this.displayName || this.username;
});

module.exports = mongoose.model("User", userSchema);
