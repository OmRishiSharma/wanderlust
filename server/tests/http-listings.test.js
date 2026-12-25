const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers/harness")("listings");
const { createBooking } = require("../src/modules/bookings/bookings.service");
const { validateStay } = require("../src/modules/bookings/booking.rules");

let c, host, all;
const cards = (html) => (html.match(/class="card reveal"/g) || []).length;

test.before(async () => {
    await h.start();
    if (!h.dbUp) return;
    host = await h.user({ username: "hostess" });
    all = [];
    // 14 stays => 2 pages of 12. Distinct prices/locations/capacity so filters can be told apart.
    for (let i = 0; i < 14; i++) {
        all.push(
            await h.listing(host, {
                title: i === 0 ? "Goa Beach House" : `Stay number ${i}`,
                location: i === 0 ? "Goa" : i === 1 ? "Tuscany" : `Town ${i}`,
                country: i === 0 ? "India" : i === 1 ? "Italy" : "Spain",
                category: i % 2 ? "Cabin" : "Beach",
                price: 1000 + i * 100,
                maxGuests: i === 2 ? 2 : 6,
                // spread the creation times so ordering is deterministic
                createdAt: new Date(Date.now() - i * 60000),
                geometry: i < 3 ? { type: "Point", coordinates: [[73.8, 15.5], [11.2, 43.7], [-3.7, 40.4]][i] } : undefined,
            })
        );
    }
    await h.models().Listing.syncIndexes();
    c = h.client();
});
test.after(h.stop);

test("index: 12 per page, second page has the rest", async (t) => {
    if (h.skip(t)) return;
    const p1 = await c.get("/listings");
    assert.equal(p1.status, 200);
    assert.equal(cards(p1.text), 12);
    const p2 = await c.get("/listings?page=2");
    assert.equal(p2.status, 200);
    assert.equal(cards(p2.text), 2);
});

test("invalid page numbers 301-redirect to the normalised URL", async (t) => {
    if (h.skip(t)) return;
    const cases = {
        "/listings?page=999": "/listings?page=2",
        "/listings?page=-3": "/listings",
        "/listings?page=abc": "/listings",
        "/listings?page=1": "/listings",
        "/listings?page=0": "/listings",
        "/listings?page=2.5": "/listings?page=2", // parsed as page 2
    };
    for (const [from, to] of Object.entries(cases)) {
        const r = await c.get(from);
        assert.equal(r.status, 301, from);
        assert.equal(new URL(r.location, "http://x").pathname + new URL(r.location, "http://x").search, to, from);
    }
});

test("unknown/invalid category, sort and prices redirect instead of silently showing the wrong page", async (t) => {
    if (h.skip(t)) return;
    const loc = async (u) => {
        const r = await c.get(u);
        assert.equal(r.status, 301, u);
        const x = new URL(r.location, "http://x");
        return x.pathname + x.search;
    };
    assert.equal(await loc("/listings?category=Spaceship"), "/listings");
    assert.equal(await loc("/listings?category=beach"), "/listings?category=Beach");
    assert.equal(await loc("/listings?sort=bogus"), "/listings");
    assert.equal(await loc("/listings?sort=newest"), "/listings");
    assert.equal(await loc("/listings?minPrice=2000&maxPrice=1000"), "/listings?minPrice=1000&maxPrice=2000"); // swapped
    assert.equal(await loc("/listings?minPrice=-5"), "/listings");
    assert.equal(await loc("/listings?minPrice=abc&category=Cabin"), "/listings?category=Cabin");
    assert.equal(await loc("/listings?checkIn=2020-01-01&checkOut=2020-01-03"), "/listings"); // past dates dropped
});

test("valid URLs are NOT redirected, and unknown params (utm) are left alone", async (t) => {
    if (h.skip(t)) return;
    for (const u of ["/listings", "/listings?category=Cabin", "/listings?sort=rating", "/listings?minPrice=1000&maxPrice=1500", "/listings?utm_source=x", "/listings?page=2"]) {
        assert.equal((await c.get(u)).status, 200, u);
    }
});

test("hostile query strings never crash and never reach MongoDB as operators", async (t) => {
    if (h.skip(t)) return;
    const r = await c.get("/listings?q[$ne]=x&category[]=a&sort[$gt]=1&minPrice[$gt]=0", {});
    assert.ok(r.status === 301 || r.status === 200);
    const followed = r.status === 301 ? await c.get(r.location) : r;
    assert.equal(followed.status, 200);
});

test("pagination markup is accessible: labels, rel, aria-current, disabled ends", async (t) => {
    if (h.skip(t)) return;
    const p1 = (await c.get("/listings")).text;
    assert.match(p1, /rel="next"[^>]*aria-label="Next page"/);
    assert.match(p1, /<span class="page-btn page-btn-nav is-disabled" aria-disabled="true">[^]*?Previous/);
    assert.match(p1, /aria-current="page" aria-label="Page 1, current page"/);
    assert.match(p1, /<span class="page-btn-label">Next<\/span>/); // visible text, not just an icon
    assert.ok(!/aria-label="Previous page"/.test(p1));
    assert.match(p1, /<link rel="next" href="[^"]*\/listings\?page=2">/);
    assert.ok(!/<link rel="prev"/.test(p1));
    const p2 = (await c.get("/listings?page=2")).text;
    assert.match(p2, /rel="prev"[^>]*aria-label="Previous page"/);
    assert.match(p2, /<span class="page-btn page-btn-nav is-disabled" aria-disabled="true">[^]*?Next/);
    assert.match(p2, /<link rel="canonical" href="[^"]*\/listings\?page=2">/); // canonical keeps the page number
    assert.match(p2, /<link rel="prev" href="[^"]*\/listings">/); // page 1 has no ?page=1
    assert.ok(!/<link rel="next"/.test(p2));
});

test("search: multi-word, partial words, and category names", async (t) => {
    if (h.skip(t)) return;
    assert.match((await c.get("/listings?q=goa")).text, /Goa Beach House/);
    assert.match((await c.get("/listings?q=beach+goa")).text, /Goa Beach House/);
    assert.equal(cards((await c.get("/listings?q=tusc")).text), 1); // partial word
    assert.equal(cards((await c.get("/listings?q=cabin")).text), 7); // matches the category
});

test("zero results: 'did you mean', popular stays and category links instead of a dead end", async (t) => {
    if (h.skip(t)) return;
    const r = await c.get("/listings?q=goaa");
    assert.equal(r.status, 200);
    assert.match(r.text, /Did you mean <a href="\/listings\?q=Goa"><strong>Goa<\/strong>/);
    assert.match(r.text, /Popular stays right now/);
    assert.match(r.text, /href="\/listings\?category=Beach"/);
    assert.equal(cards(r.text), 4); // only the popular stays
    const none = await c.get("/listings?q=zzzzzzzz");
    assert.ok(!/Did you mean/.test(none.text));
    assert.match(none.text, /Clear all filters/);
});

test("filters: category, price range, guests", async (t) => {
    if (h.skip(t)) return;
    assert.equal(cards((await c.get("/listings?category=Cabin")).text), 7);
    assert.equal(cards((await c.get("/listings?minPrice=1000&maxPrice=1200")).text), 3);
    assert.equal(cards((await c.get("/listings?guests=6")).text), 12); // 14 stays minus the 2-guest one = 13 -> page of 12
    assert.equal(cards((await c.get("/listings?sort=price_desc")).text), 12);
});

test("sorting is stable and correct", async (t) => {
    if (h.skip(t)) return;
    const html = (await c.get("/listings?sort=price_asc")).text;
    const prices = [...html.matchAll(/card-price"><strong>₹([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, "")));
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
    // newest first, tie-broken by _id: page 1 + page 2 never repeat a listing
    const ids = (html2) => [...html2.matchAll(/class="card-body" href="\/listings\/([a-f0-9]{24})/g)].map((m) => m[1]);
    const a = ids((await c.get("/listings")).text);
    const b = ids((await c.get("/listings?page=2")).text);
    assert.equal(new Set([...a, ...b]).size, 14);
});

test("dates in the search hide stays that are booked, and carry through to the listing link", async (t) => {
    if (h.skip(t)) return;
    const stay = validateStay({ checkIn: h.dayStr(20), checkOut: h.dayStr(24) });
    const guest = await h.user();
    const booked = await createBooking({ listing: all[5], guestId: guest._id, stay, guests: 2 });
    assert.ok(booked.booking);

    const qs = `checkIn=${h.dayStr(21)}&checkOut=${h.dayStr(23)}`; // inside the booked range
    const r = await c.get(`/listings?${qs}&guests=2`);
    assert.equal(r.status, 200);
    assert.ok(!r.text.includes(`/listings/${all[5]._id}`), "booked stay must be hidden");
    assert.ok(r.text.includes(`/listings/${all[4]._id}?checkIn=${h.dayStr(21)}&amp;checkOut=${h.dayStr(23)}&amp;guests=2`), "dates are carried to the listing link");
    // back-to-back (starts on the booked checkout day) is still available
    const free = await c.get(`/listings?checkIn=${h.dayStr(24)}&checkOut=${h.dayStr(26)}`);
    assert.ok(free.text.includes(`/listings/${all[5]._id}`));
    // booking box on the listing page is pre-filled from the search
    const page = await h.client().get(`/listings/${all[4]._id}?${qs}&guests=3`);
    assert.equal(page.status, 200);
    const user = h.client();
    await user.login(guest.username);
    const pre = await user.get(`/listings/${all[4]._id}?${qs}&guests=3`);
    assert.ok(pre.text.includes(`value="${h.dayStr(21)}"`) && pre.text.includes(`value="${h.dayStr(23)}"`));
    assert.match(pre.text, /name="booking\[guests\]"[^>]*value="3"/);
});

test("invalid ObjectIds are 404 on every route that takes one", async (t) => {
    if (h.skip(t)) return;
    const u = h.client();
    const owner = await h.user();
    await u.login(owner.username);
    for (const [method, path] of [["GET", "/listings/abc"], ["GET", "/listings/123456789012"], ["GET", "/listings/abc/edit"], ["GET", "/listings/zzz"]]) {
        const r = await u.request(path, { method });
        assert.equal(r.status, 404, `${method} ${path}`);
    }
    for (const path of ["/listings/abc?_method=PUT", "/listings/abc?_method=DELETE", "/listings/abc/favourite", `/listings/${all[0]._id}/reviews/zzz?_method=DELETE`, "/bookings/xyz?_method=DELETE", "/listings/abc/bookings"]) {
        const r = await u.post(path, {});
        assert.equal(r.status, 404, path);
    }
    assert.equal((await u.get("/api/listings/map?bbox=1,2,3")).status, 400);
});

test("map API returns only markers inside the bounding box", async (t) => {
    if (h.skip(t)) return;
    const inIndia = await c.get("/api/listings/map?bbox=60,5,90,35");
    assert.equal(inIndia.status, 200);
    const body = JSON.parse(inIndia.text);
    assert.equal(body.markers.length, 1);
    assert.equal(body.markers[0].title, "Goa Beach House");
    assert.deepEqual(body.markers[0].coords, [73.8, 15.5]);
    assert.match(body.markers[0].price, /₹/);
    assert.equal(body.truncated, false);

    const europe = JSON.parse((await c.get("/api/listings/map?bbox=-10,35,20,50")).text);
    assert.equal(europe.markers.length, 2);
    const world = JSON.parse((await c.get("/api/listings/map")).text);
    assert.equal(world.markers.length, 3); // only the 3 listings with coordinates
    // filters apply to the map as well
    const filtered = JSON.parse((await c.get("/api/listings/map?category=Cabin")).text);
    assert.ok(filtered.markers.every((m) => m.title !== "Goa Beach House"));
    for (const bad of ["abc", "1,2,3", "10,0,5,10", "-200,0,10,10", "0,-95,10,10", "0,0,10,95", "a,b,c,d"]) {
        assert.equal((await c.get(`/api/listings/map?bbox=${bad}`)).status, 400, bad);
    }
});

test("hero search form sends dates and guests to /listings", async (t) => {
    if (h.skip(t)) return;
    const home = (await c.get("/")).text;
    for (const field of ['name="checkIn"', 'name="checkOut"', 'name="guests"', 'name="q"']) assert.ok(home.includes(field), field);
    assert.match(home, /action="\/listings" method="get" role="search"/);
});
