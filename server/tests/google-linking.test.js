// Google sign-in must not leave a squatter's password working on the account it links to.
const h = require("./helpers/harness")("google");
const test = require("node:test");
const assert = require("node:assert/strict");

// Stand in for Google: the "token" is the address, already verified.
const firebase = require.resolve("../src/modules/auth/firebase");
require.cache[firebase] = {
    id: firebase,
    filename: firebase,
    loaded: true,
    exports: { verifyIdToken: async (email) => ({ email, emailVerified: true }) },
};

const auth = require("../src/modules/auth/auth.service");
const User = require("../src/modules/users/user.model");

test.before(h.start);
test.after(h.stop);

const passwordWorks = async (email) => !(await (await User.findOne({ email })).authenticate(h.PASSWORD)).error;

test("linking to a never-verified account replaces its password", async (t) => {
    if (h.skip(t)) return;
    await auth.register({ username: "squatter", email: "victim@example.com", password: h.PASSWORD });
    const { user } = await auth.signInWithGoogle("victim@example.com");
    assert.equal(user.username, "squatter");
    assert.equal(user.emailVerified, true);
    assert.equal(await passwordWorks("victim@example.com"), false);
});

test("linking to a verified account keeps its password", async (t) => {
    if (h.skip(t)) return;
    await auth.register({ username: "owner", email: "owner@example.com", password: h.PASSWORD });
    await User.updateOne({ email: "owner@example.com" }, { emailVerified: true });
    await auth.signInWithGoogle("owner@example.com");
    assert.equal(await passwordWorks("owner@example.com"), true);
});
