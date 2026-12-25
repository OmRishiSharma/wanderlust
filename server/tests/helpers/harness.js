// Shared test harness: a throwaway database per test file, the real Express app on an
// ephemeral port, a cookie-aware HTTP client with CSRF handling, and small data factories.
//
//   const h = require("./helpers/harness")("auth");   // MUST be called before anything requires ../app
//   test.before(h.start); test.after(h.stop);
//
// Needs a MongoDB (default: local). Override the server with TEST_MONGO_BASE, e.g.
// TEST_MONGO_BASE=mongodb://127.0.0.1:27017/. If it can't be reached, tests are skipped, not failed.
process.env.NODE_ENV = "test";
const mongoose = require("mongoose");
const crypto = require("crypto");

const PASSWORD = "Sup3rSecret#pw";

class Client {
    constructor(base) {
        this.base = base;
        this.jar = {};
        this.csrf = null;
    }
    _store(res) {
        for (const c of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
            const [kv] = c.split(";");
            const i = kv.indexOf("=");
            const k = kv.slice(0, i);
            const v = kv.slice(i + 1);
            if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c)) delete this.jar[k];
            else this.jar[k] = v;
        }
    }
    cookie() {
        return Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join("; ");
    }
    async request(path, { method = "GET", headers = {}, body, redirect = "manual" } = {}) {
        const res = await fetch(this.base + path, { method, headers: { cookie: this.cookie(), ...headers }, body, redirect });
        this._store(res);
        const text = await res.text();
        const m = text.match(/name="csrf-token" content="([a-f0-9]+)"/);
        if (m) this.csrf = m[1];
        return { status: res.status, headers: res.headers, text, location: res.headers.get("location") };
    }
    get(path, headers) {
        return this.request(path, { headers });
    }
    async ensureCsrf() {
        if (!this.csrf) await this.get("/privacy");
    }
    // Form POST with the CSRF token in the query string (works for urlencoded and multipart forms alike).
    async post(path, data = {}, { csrf = true, headers = {} } = {}) {
        if (csrf) await this.ensureCsrf();
        const sep = path.includes("?") ? "&" : "?";
        const url = csrf ? `${path}${sep}_csrf=${this.csrf}` : path;
        return this.request(url, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
            body: new URLSearchParams(data).toString(),
        });
    }
    async postJson(path, data, { csrf = true, headers = {} } = {}) {
        if (csrf) await this.ensureCsrf();
        return this.request(path, {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json", ...(csrf ? { "x-csrf-token": this.csrf } : {}), ...headers },
            body: JSON.stringify(data),
        });
    }
    async postForm(path, formData) {
        await this.ensureCsrf();
        const sep = path.includes("?") ? "&" : "?";
        return this.request(`${path}${sep}_csrf=${this.csrf}`, { method: "POST", body: formData });
    }
    async login(username, password = PASSWORD, extra = {}) {
        await this.get("/login");
        const res = await this.post("/login", { username, password, ...extra });
        // The session is regenerated on a successful login: pick up the new CSRF token. (Skipped on failure so the
        // flash message is still waiting for the next page the test requests.)
        if (!(res.location || "").startsWith("/login")) await this.get("/privacy");
        return res;
    }
}

module.exports = function harness(name) {
    const url = (process.env.TEST_MONGO_BASE || "mongodb://127.0.0.1:27017/") + `wanderlust_test_${name}`;
    process.env.MONGO_URL = url; // must be set before ../../app / config are loaded
    const h = { dbUp: false, PASSWORD, url, Client };

    h.start = async () => {
        try {
            await mongoose.connect(url, { serverSelectionTimeoutMS: 3000 });
            h.dbUp = true;
        } catch {
            return;
        }
        await mongoose.connection.dropDatabase();
        const app = require("../../src/app");
        await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
        await new Promise((resolve) => { h.server = app.listen(0, resolve); });
        h.base = `http://127.0.0.1:${h.server.address().port}`;
    };
    h.stop = async () => {
        if (h.server) h.server.close();
        if (h.dbUp) {
            await mongoose.connection.dropDatabase();
            await mongoose.disconnect();
        }
    };
    h.client = () => new Client(h.base);
    // Use at the top of every test:  if (h.skip(t)) return;
    h.skip = (t) => {
        if (h.dbUp) return false;
        t.skip("MongoDB not reachable");
        return true;
    };

    // ---- factories -------------------------------------------------------------------------------------
    h.models = () => ({
        User: require("../../src/modules/users/user.model"),
        Listing: require("../../src/modules/listings/listing.model"),
        Review: require("../../src/modules/reviews/review.model"),
        Booking: require("../../src/modules/bookings/booking.model"),
        BookingNight: require("../../src/modules/bookings/bookingNight.model"),
    });
    let n = 0;
    h.user = async (overrides = {}) => {
        const { User } = h.models();
        n++;
        const username = overrides.username || `user${n}_${crypto.randomBytes(2).toString("hex")}`;
        const { password = PASSWORD, ...rest } = overrides;
        return User.register(new User({ username, email: rest.email || `${username}@example.com`, ...rest }), password);
    };
    h.listing = async (owner, overrides = {}) => {
        const { Listing } = h.models();
        n++;
        return Listing.create({
            title: `Test stay ${n}`, description: "A perfectly good description.", location: "Goa", country: "India",
            price: 1000, currency: "INR", category: "Beach", maxGuests: 4, owner: owner._id,
            image: { url: "https://images.unsplash.com/photo-1547699224-0924faf995c6?w=800" }, ...overrides,
        });
    };
    const DAY = 86400000;
    const dayStr = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
    h.dayStr = dayStr;
    // A finished stay (check-out `daysAgo` days ago) so the guest may review.
    h.completedStay = async (listing, guest, daysAgo = 5) => {
        const { Booking } = h.models();
        const checkOut = new Date(`${dayStr(-daysAgo)}T00:00:00Z`);
        return Booking.create({
            listing: listing._id, guest: guest._id, checkIn: new Date(checkOut.getTime() - 2 * DAY), checkOut, nights: 2, guests: 1,
            currency: listing.currency, pricePerNight: listing.price, totalPrice: 2 * listing.price, status: "confirmed",
        });
    };
    return h;
};
module.exports.PASSWORD = PASSWORD;
module.exports.Client = Client;
