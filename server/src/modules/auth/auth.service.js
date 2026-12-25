// Account rules: registration, Google sign-in, password reset and email verification.
// No req/res here, so the HTML pages and the JSON API share the same behaviour.
const crypto = require("crypto");
const config = require("../../config");
const User = require("../users/user.model");
const realtime = require("../../realtime");
const { verifyIdToken } = require("./firebase");
const { createToken, hash } = require("./tokens");
const { sendMail } = require("../../services/mailer");

const RESET_TTL = 60 * 60 * 1000; // 1 hour
const VERIFY_TTL = 24 * 60 * 60 * 1000; // 24 hours

// Where emailed links point: the React screens when they are built, otherwise the server pages.
let reactScreens = false;
const useReactScreens = () => (reactScreens = true);
const verifyPath = (token) => `${reactScreens ? "/app" : ""}/verify/${token}`;
const resetPath = (token) => `${reactScreens ? "/app" : ""}/reset/${token}`;

const randomPassword = () => crypto.randomBytes(32).toString("hex");

// Returns { user } or { error } (email or username already in use).
async function register({ username, email, password }) {
    if (await User.exists({ email: email.toLowerCase() })) {
        return { error: "An account with that email already exists. Try logging in or resetting your password." };
    }
    try {
        return { user: await User.register(new User({ username, email }), password) };
    } catch (err) {
        if (err.name === "UserExistsError") return { error: err.message };
        throw err;
    }
}

// Returns { user } or { status, error }.
async function signInWithGoogle(idToken) {
    const fbUser = await verifyIdToken(idToken);
    const email = (fbUser.email || "").toLowerCase().trim();
    if (!email) return { status: 400, error: "Firebase account did not provide an email address." };
    // Never link or create accounts from an unverified email: anyone can sign up to Firebase
    // with someone else's address, and we'd otherwise log them into that person's account.
    if (!fbUser.emailVerified) return { status: 403, error: "Please verify your email address with Google/Firebase first." };

    const existing = await User.findOne({ email });
    if (existing) {
        if (!existing.emailVerified) {
            // Nobody has proved they own this address until now, so whoever created the account
            // may not be this person. Drop the old password, lockout state, pending tokens and sessions.
            await existing.setPassword(randomPassword());
            existing.attempts = 0;
            existing.resetTokenHash = undefined;
            existing.resetExpires = undefined;
            existing.verifyTokenHash = undefined;
            existing.verifyExpires = undefined;
            existing.emailVerified = true;
            existing.hasPassword = false;
            existing.sessionVersion += 1; // ends the previous holder's sessions
            await existing.save();
            realtime.endUser(existing._id);
        }
        if (existing.suspended) return { status: 403, error: "This account has been suspended." };
        return { user: existing };
    }

    const rawName = (fbUser.displayName || email.split("@")[0]).replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 25) || "user";
    let username = rawName;
    let count = 1;
    while (await User.findByUsername(username)) username = `${rawName.slice(0, 20)}_${count++}`;
    const user = new User({ username, email, emailVerified: true, hasPassword: false });
    await user.setPassword(randomPassword());
    await user.save();
    return { user };
}

// `linkFor(token)` builds the absolute URL that goes into the email.
async function sendVerificationEmail(user, linkFor) {
    const t = createToken(VERIFY_TTL);
    await User.updateOne({ _id: user._id }, { verifyTokenHash: t.hash, verifyExpires: t.expires });
    await sendMail({
        to: user.email,
        subject: "Verify your Wanderlust email",
        text: `Hi ${user.username},\n\nPlease confirm your email address by opening this link (valid for 24 hours):\n${linkFor(t.token)}\n\nIf you didn't create an account you can ignore this message.`,
    });
}

// Silent when no account matches, so it can't be used to discover registered emails.
async function requestPasswordReset(email, linkFor) {
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return;
    const t = createToken(RESET_TTL);
    await User.updateOne({ _id: user._id }, { resetTokenHash: t.hash, resetExpires: t.expires });
    const sending = sendMail({
        to: user.email,
        subject: "Reset your Wanderlust password",
        text: `Hi ${user.username},\n\nUse this link to choose a new password. It works once and expires in 1 hour:\n${linkFor(t.token)}\n\nIf you didn't ask for this, you can ignore this email; your password won't change.`,
    }).catch((e) => console.error("reset email failed:", e.message));
    // serverless functions stop with the response, so only there is the send waited for
    if (config.isVercel) await sending;
}

const findByResetToken = (token) =>
    User.findOne({ resetTokenHash: hash(token), resetExpires: { $gt: new Date() } }).select("+resetTokenHash +resetExpires");

// Returns false when the link is invalid or expired.
async function resetPassword(token, password) {
    const user = await findByResetToken(token);
    if (!user) return false;
    await user.setPassword(password);
    user.resetTokenHash = undefined; // single-use
    user.resetExpires = undefined;
    user.attempts = 0; // clear any lockout
    user.emailVerified = true; // they proved control of the mailbox
    user.hasPassword = true;
    user.sessionVersion += 1; // signs out every existing session
    await user.save();
    realtime.endUser(user._id);
    return true;
}

async function verifyEmail(token) {
    const user = await User.findOne({ verifyTokenHash: hash(token), verifyExpires: { $gt: new Date() } }).select(
        "+verifyTokenHash +verifyExpires"
    );
    if (!user) return false;
    user.emailVerified = true;
    user.verifyTokenHash = undefined;
    user.verifyExpires = undefined;
    await user.save();
    return true;
}

module.exports = {
    register,
    signInWithGoogle,
    sendVerificationEmail,
    requestPasswordReset,
    findByResetToken,
    resetPassword,
    verifyEmail,
    useReactScreens,
    verifyPath,
    resetPath,
};
