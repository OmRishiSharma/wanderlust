const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers/harness")("rb");

const flash = (html) => [...html.matchAll(/<span>([^<]*)<\/span>\s*<button type="button" class="toast-close"/g)].map((m) => m[1].replace(/&#39;/g, "'").replace(/&amp;/g, "&"));
const bookingForm = (a, b, guests = 2) => ({ "booking[checkIn]": a, "booking[checkOut]": b, "booking[guests]": String(guests) });
const reviewForm = (rating, comment) => ({ "review[rating]": String(rating), "review[comment]": comment });

let host, hostClient;
test.before(async () => {
    await h.start();
    if (!h.dbUp) return;
    host = await h.user({ username: "thehost" });
    hostClient = h.client();
    await hostClient.login("thehost");
});
test.after(h.stop);

async function loggedIn(username) {
    const u = await h.user({ username });
    const c = h.client();
    await c.login(username);
    return { u, c };
}

// ======================= REVIEWS =============================================================
test("reviews: only after a completed stay", async (t) => {
    if (h.skip(t)) return;
    const { Review } = h.models();
    const listing = await h.listing(host);
    const { u, c } = await loggedIn("never_stayed");

    // no booking at all
    let r = await c.post(`/listings/${listing._id}/reviews`, reviewForm(5, "Great place"));
    assert.equal(r.status, 302);
    assert.ok(flash((await c.get(`/listings/${listing._id}`)).text).some((m) => /after your check-out/.test(m)));
    assert.equal(await Review.countDocuments({ listing: listing._id }), 0);
    // the form isn't even offered
    assert.match((await c.get(`/listings/${listing._id}`)).text, /Reviews are open to guests after their stay/);

    // a booking whose check-out is still in the future doesn't count
    const { Booking } = h.models();
    await Booking.create({
        listing: listing._id, guest: u._id, checkIn: new Date(`${h.dayStr(2)}T00:00:00Z`), checkOut: new Date(`${h.dayStr(5)}T00:00:00Z`),
        nights: 3, guests: 1, pricePerNight: 1000, totalPrice: 3000, status: "confirmed",
    });
    await c.post(`/listings/${listing._id}/reviews`, reviewForm(5, "Too early"));
    assert.equal(await Review.countDocuments({ listing: listing._id }), 0);

    // a cancelled completed stay doesn't count either
    const cancelled = await h.completedStay(listing, u, 10);
    await Booking.updateOne({ _id: cancelled._id }, { status: "cancelled" });
    await c.post(`/listings/${listing._id}/reviews`, reviewForm(5, "Cancelled stay"));
    assert.equal(await Review.countDocuments({ listing: listing._id }), 0);

    // a completed one does
    await h.completedStay(listing, u, 3);
    assert.match((await c.get(`/listings/${listing._id}`)).text, /Leave a review/);
    r = await c.post(`/listings/${listing._id}/reviews`, reviewForm(5, "Wonderful stay, thank you!"));
    assert.equal(r.location, `/listings/${listing._id}#reviews`);
    assert.equal(await Review.countDocuments({ listing: listing._id }), 1);
});

test("reviews: one per guest per listing; hosts cannot review themselves", async (t) => {
    if (h.skip(t)) return;
    const { Review } = h.models();
    const listing = await h.listing(host);
    const { u, c } = await loggedIn("reviewer_once");
    await h.completedStay(listing, u);
    await c.post(`/listings/${listing._id}/reviews`, reviewForm(4, "First review"));
    await c.post(`/listings/${listing._id}/reviews`, reviewForm(1, "Second attempt"));
    assert.equal(await Review.countDocuments({ listing: listing._id, author: u._id }), 1);
    assert.ok(flash((await c.get(`/listings/${listing._id}`)).text).some((m) => /already reviewed/.test(m)));
    assert.equal((await Review.findOne({ author: u._id })).comment, "First review");

    await h.completedStay(listing, host); // even with a "stay", owners can't review their own place
    await hostClient.post(`/listings/${listing._id}/reviews`, reviewForm(5, "Best host ever (me)"));
    assert.equal(await Review.countDocuments({ listing: listing._id, author: host._id }), 0);
});

test("reviews: rating must be an integer 1-5 and the comment length-limited", async (t) => {
    if (h.skip(t)) return;
    const { Review } = h.models();
    const listing = await h.listing(host);
    const { u, c } = await loggedIn("validator");
    await h.completedStay(listing, u);
    for (const bad of [reviewForm(0, "ok"), reviewForm(6, "ok"), reviewForm(3.5, "ok"), reviewForm("abc", "ok"), reviewForm(-1, "ok"), reviewForm(5, ""), reviewForm(5, "  "), reviewForm(5, "ab"), reviewForm(5, "x".repeat(1501))]) {
        const r = await c.post(`/listings/${listing._id}/reviews`, bad);
        assert.equal(r.status, 400, JSON.stringify(bad).slice(0, 60));
    }
    assert.equal(await Review.countDocuments({ listing: listing._id }), 0);
    assert.equal((await c.post(`/listings/${listing._id}/reviews`, reviewForm(5, "x".repeat(1500)))).status, 302); // boundary is OK
});

test("reviews: user-supplied HTML is escaped everywhere it's rendered", async (t) => {
    if (h.skip(t)) return;
    const listing = await h.listing(host);
    const { u, c } = await loggedIn("xss_attacker");
    await h.completedStay(listing, u);
    const payload = `<script>alert(1)</script><img src=x onerror=alert(2)> "quoted" 'single'`;
    await c.post(`/listings/${listing._id}/reviews`, reviewForm(5, payload));
    const html = (await h.client().get(`/listings/${listing._id}`)).text;
    assert.ok(!html.includes("<script>alert(1)"), "raw script tag must not appear");
    assert.ok(!html.includes("<img src=x onerror"), "raw img tag must not appear");
    assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
    // a malicious *username/display name* is escaped too
    const { User } = h.models();
    await User.updateOne({ _id: u._id }, { displayName: `<svg onload=alert(3)>` });
    const html2 = (await h.client().get(`/listings/${listing._id}`)).text;
    assert.ok(!html2.includes("<svg onload"));
    assert.ok(html2.includes("&lt;svg onload=alert(3)&gt;"));
});

test("reviews: deleting recalculates the average and count; only author/admin may delete", async (t) => {
    if (h.skip(t)) return;
    const { Listing, Review } = h.models();
    const listing = await h.listing(host);
    const a = await loggedIn("rev_a");
    const b = await loggedIn("rev_b");
    await h.completedStay(listing, a.u);
    await h.completedStay(listing, b.u);
    await a.c.post(`/listings/${listing._id}/reviews`, reviewForm(5, "Five stars from A"));
    await b.c.post(`/listings/${listing._id}/reviews`, reviewForm(2, "Two stars from B"));
    let l = await Listing.findById(listing._id);
    assert.equal(l.reviewCount, 2);
    assert.equal(l.avgRating, 3.5);

    const rb = await Review.findOne({ author: b.u._id });
    // someone else cannot delete it
    await a.c.post(`/listings/${listing._id}/reviews/${rb._id}?_method=DELETE`, {});
    assert.ok(await Review.exists({ _id: rb._id }), "non-author delete must be refused");
    // the author can; stats recalculated
    await b.c.post(`/listings/${listing._id}/reviews/${rb._id}?_method=DELETE`, {});
    l = await Listing.findById(listing._id);
    assert.equal(l.reviewCount, 1);
    assert.equal(l.avgRating, 5);

    // an admin can delete anyone's review; zero reviews resets to 0/0
    const admin = await h.user({ username: "rev_admin", role: "admin" });
    const ac = h.client();
    await ac.login("rev_admin");
    const ra = await Review.findOne({ author: a.u._id });
    await ac.post(`/listings/${listing._id}/reviews/${ra._id}?_method=DELETE`, {});
    l = await Listing.findById(listing._id);
    assert.equal(l.reviewCount, 0);
    assert.equal(l.avgRating, 0);
    assert.ok(admin);
});

test("'New' badge means no reviews yet; otherwise the rating and review count show", async (t) => {
    if (h.skip(t)) return;
    const fresh = await h.listing(host, { title: "Brand new listing" });
    await h.listing(host, { title: "Rated listing", avgRating: 4.5, reviewCount: 2 });
    const html = (await h.client().get("/listings")).text;
    const card = (title) => html.split('<article class="card').find((s) => s.includes(title)) || "";
    assert.match(card("Brand new listing"), /rating-new" title="No reviews yet">New</);
    assert.match(card("Rated listing"), /4\.5 <span class="rating-count">\(2\)<\/span>/);
    assert.match((await h.client().get(`/listings/${fresh._id}`)).text, /No reviews yet/);
});

// ======================= BOOKINGS ============================================================
test("bookings: every invalid request is rejected and nothing is stored", async (t) => {
    if (h.skip(t)) return;
    const { Booking } = h.models();
    const listing = await h.listing(host, { maxGuests: 3 });
    const { c } = await loggedIn("booker");
    const attempt = async (a, b, g) => {
        const r = await c.post(`/listings/${listing._id}/bookings`, bookingForm(a, b, g));
        return { r, msg: flash((await c.get(`/listings/${listing._id}`)).text).join(" | ") };
    };
    let x = await attempt(h.dayStr(-3), h.dayStr(2), 2);
    assert.match(x.msg, /cannot be in the past/);
    x = await attempt(h.dayStr(10), h.dayStr(10), 2); // same-day check-in and check-out
    assert.match(x.msg, /after check-in/);
    x = await attempt(h.dayStr(12), h.dayStr(10), 2); // check-out before check-in
    assert.match(x.msg, /after check-in/);
    x = await attempt(h.dayStr(10), h.dayStr(41), 2); // 31 nights
    assert.match(x.msg, /limited to 30 nights/);
    x = await attempt(h.dayStr(10), h.dayStr(12), 4); // guests above the listing's maximum
    assert.match(x.msg, /sleeps up to 3/);
    x = await attempt("not-a-date", "2030-13-45", 2);
    assert.match(x.msg, /valid check-in/);
    x = await attempt("2030-02-30", "2030-03-02", 2); // impossible calendar date
    assert.match(x.msg, /valid check-in/);
    assert.equal((await attempt(h.dayStr(10), h.dayStr(12), 0)).r.status, 400);
    assert.equal((await attempt(h.dayStr(10), h.dayStr(12), 99)).r.status, 400);
    assert.equal(await Booking.countDocuments({ listing: listing._id }), 0);
});

test("bookings: check-in today is allowed; dates are stored as UTC date-only; price is snapshotted", async (t) => {
    if (h.skip(t)) return;
    const { Booking } = h.models();
    const listing = await h.listing(host, { price: 25, currency: "USD", title: "Priced in dollars" });
    const { c } = await loggedIn("today_booker");
    const r = await c.post(`/listings/${listing._id}/bookings`, bookingForm(h.dayStr(0), h.dayStr(2), 1));
    assert.equal(r.location, "/trips");
    const b = await Booking.findOne({ listing: listing._id });
    assert.equal(b.nights, 2);
    assert.equal(b.checkIn.toISOString(), `${h.dayStr(0)}T00:00:00.000Z`); // midnight UTC: no timezone drift
    assert.equal(b.checkOut.toISOString(), `${h.dayStr(2)}T00:00:00.000Z`);
    assert.equal(b.currency, "USD");
    assert.equal(b.totalPrice, 50);
    // a later price change doesn't alter the existing booking
    await listing.updateOne({ price: 999 });
    assert.equal((await Booking.findById(b._id)).totalPrice, 50);
    // the trips page shows the amount in the booking's own currency
    assert.match((await c.get("/trips")).text, /\$50/);
});

test("bookings: you can't book your own listing; overlaps rejected; back-to-back allowed; cancel frees the dates", async (t) => {
    if (h.skip(t)) return;
    const { Booking, BookingNight } = h.models();
    const listing = await h.listing(host);
    const msg = async (c) => flash((await c.get(`/listings/${listing._id}`)).text).join(" | ");

    await hostClient.post(`/listings/${listing._id}/bookings`, bookingForm(h.dayStr(30), h.dayStr(32), 1));
    assert.match(await msg(hostClient), /can't book your own listing/);
    assert.equal(await Booking.countDocuments({ listing: listing._id }), 0);

    const g1 = await loggedIn("guest_one");
    const g2 = await loggedIn("guest_two");
    assert.equal((await g1.c.post(`/listings/${listing._id}/bookings`, bookingForm(h.dayStr(30), h.dayStr(34)))).location, "/trips");
    await g2.c.post(`/listings/${listing._id}/bookings`, bookingForm(h.dayStr(33), h.dayStr(36)));
    assert.match(await msg(g2.c), /no longer available/);
    assert.equal((await g2.c.post(`/listings/${listing._id}/bookings`, bookingForm(h.dayStr(34), h.dayStr(36)))).location, "/trips"); // starts on the first guest's check-out day
    assert.equal(await BookingNight.countDocuments({ listing: listing._id }), 6);

    // other users can't cancel it; the guest can, and the nights are released
    const bk = await Booking.findOne({ guest: g1.u._id });
    const stranger = await loggedIn("stranger");
    assert.equal((await stranger.c.post(`/bookings/${bk._id}?_method=DELETE`, {})).status, 403);
    assert.equal((await Booking.findById(bk._id)).status, "confirmed");
    assert.equal((await g1.c.post(`/bookings/${bk._id}?_method=DELETE`, {})).location, "/trips");
    assert.equal((await Booking.findById(bk._id)).status, "cancelled");
    assert.equal(await BookingNight.countDocuments({ listing: listing._id }), 2);
    assert.equal((await g2.c.post(`/listings/${listing._id}/bookings`, bookingForm(h.dayStr(30), h.dayStr(34)))).location, "/trips"); // free again
});

test("trips page: upcoming vs past, with 'Leave a review' for finished stays", async (t) => {
    if (h.skip(t)) return;
    const listing = await h.listing(host, { title: "Trip listing" });
    const { u, c } = await loggedIn("tripper");
    await h.completedStay(listing, u, 7);
    await c.post(`/listings/${listing._id}/bookings`, bookingForm(h.dayStr(15), h.dayStr(17)));
    const html = (await c.get("/trips")).text;
    assert.match(html, /Past &amp; cancelled/);
    assert.match(html, /Leave a review/);
    assert.match(html, /badge badge-ok">Confirmed/);
});

// ======================= FAVOURITES ==========================================================
test("favourites: logged-out toggle goes to login and returns to the same page", async (t) => {
    if (h.skip(t)) return;
    const listing = await h.listing(host);
    await h.user({ username: "fav_user" });
    const anon = h.client();
    const r = await anon.post(`/listings/${listing._id}/favourite`, {}, { headers: { referer: `${anon.base}/listings?category=Beach&page=2` } });
    assert.equal(r.status, 302);
    assert.equal(r.location, `/login?next=${encodeURIComponent("/listings?category=Beach&page=2")}`);
    const back = await anon.post("/login", { username: "fav_user", password: h.PASSWORD, next: "/listings?category=Beach&page=2" });
    assert.equal(back.location, "/listings?category=Beach&page=2");
    // referer from another site is never used as a redirect target
    const evil = h.client();
    const r2 = await evil.post(`/listings/${listing._id}/favourite`, {}, { headers: { referer: "https://evil.com/phish" } });
    assert.equal(r2.location, "/login");
});

test("favourites: toggle is idempotent, works as JSON (no reload) and without JS (redirect)", async (t) => {
    if (h.skip(t)) return;
    const { User } = h.models();
    const listing = await h.listing(host);
    const { u, c } = await loggedIn("fav_toggler");
    const toggle = () => c.postJson(`/listings/${listing._id}/favourite`, {});
    assert.deepEqual(JSON.parse((await toggle()).text), { saved: true });
    assert.deepEqual(JSON.parse((await toggle()).text), { saved: false });
    // hammering the button never creates duplicates
    await Promise.all(Array.from({ length: 8 }, async () => c.postJson(`/listings/${listing._id}/favourite`, {})));
    const favs = (await User.findById(u._id)).favourites.filter((f) => f.equals(listing._id));
    assert.ok(favs.length <= 1, `favourites must never contain duplicates (got ${favs.length})`);
    // no-JS form post redirects back with a flash
    const r = await c.post(`/listings/${listing._id}/favourite`, {}, { headers: { referer: `${c.base}/listings/${listing._id}` } });
    assert.equal(r.location, `/listings/${listing._id}`);
    assert.equal((await c.postJson(`/listings/${listing._id}/favourite`, {}, { csrf: false })).status, 403);
    assert.equal((await c.get("/favourites")).status, 200);
});
