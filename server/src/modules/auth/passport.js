// Passport configuration: log in with a username OR an email address (case-insensitive).
const passport = require("passport");
const LocalStrategy = require("passport-local");
const User = require("../users/user.model");

passport.use(
    new LocalStrategy(async (identifier, password, done) => {
        try {
            const id = String(identifier || "").trim();
            if (!id || typeof password !== "string" || !password) return done(null, false, { message: "Incorrect username or password." });

            const query = id.includes("@") ? { email: id.toLowerCase() } : { username: new RegExp(`^${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") };
            const user = await User.findOne(query);
            if (!user) {
                // Burn comparable time so response timing doesn't reveal whether the account exists.
                await new User().setPassword("timing-padding").catch(() => {});
                return done(null, false, { message: "Incorrect username or password." });
            }
            // passport-local-mongoose's instance method handles hashing, attempt counting and lockout.
            const result = await user.authenticate(password);
            if (result.error) return done(null, false, { message: result.error.message });
            if (result.user.suspended) return done(null, false, { message: "This account has been suspended." });
            return done(null, result.user);
        } catch (err) {
            return done(err);
        }
    })
);

// The session holds the username and the account's sessionVersion. A password change, reset or
// suspension raises the version, which ends older sessions whatever store holds them.
passport.serializeUser((user, done) => done(null, { u: user.username, v: user.sessionVersion || 0 }));
passport.deserializeUser(async (saved, done) => {
    try {
        const { u, v } = typeof saved === "string" ? { u: saved, v: 0 } : saved; // older sessions hold just the name
        const user = await User.findOne({ username: u });
        done(null, user && !user.suspended && (user.sessionVersion || 0) === v ? user : false);
    } catch (err) {
        done(err);
    }
});

module.exports = passport;
