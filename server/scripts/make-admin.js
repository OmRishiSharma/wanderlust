// Gives an existing account the admin role:   npm run make-admin -- you@example.com
const { connect, mongoose } = require("../src/db/connection");
const User = require("../src/modules/users/user.model");

(async () => {
    const who = (process.argv[2] || "").trim();
    if (!who) throw new Error("Usage: npm run make-admin -- <email or username>");
    await connect();
    const user = await User.findOneAndUpdate(
        who.includes("@") ? { email: who.toLowerCase() } : { username: who },
        { role: "admin", suspended: false },
        { returnDocument: "after" }
    );
    if (!user) throw new Error(`No account found for "${who}". Sign up first, then run this again.`);
    console.log(`${user.username} is now an administrator.`);
})()
    .catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
