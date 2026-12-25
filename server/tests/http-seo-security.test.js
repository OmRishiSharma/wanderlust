const fs = require("fs");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers/harness")("seo");
const { errorHandler } = require("../src/middleware/errors");

const PROXY = { "x-forwarded-proto": "https", "x-forwarded-host": "wanderlust-ashy-five.vercel.app" };
const ldBlocks = (html) => [...html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

let c, host, listing;
test.before(async () => {
    await h.start();
    if (!h.dbUp) return;
    host = await h.user({ username: "seo_host" });
    listing = await h.listing(host, {
        title: `Breakout </script><script>alert(1)</script> title`, avgRating: 4.5, reviewCount: 2,
        geometry: { type: "Point", coordinates: [73.8, 15.5] }, amenities: ["Wi-Fi", "Pool"],
    });
    c = h.client();
});
test.after(h.stop);

test("canonical, og:url, sitemap and robots use the public https origin behind a proxy", async (t) => {
    if (h.skip(t)) return;
    const origin = "https://wanderlust-ashy-five.vercel.app";
    const page = (await c.get(`/listings/${listing._id}`, PROXY)).text;
    assert.ok(page.includes(`<link rel="canonical" href="${origin}/listings/${listing._id}">`));
    assert.ok(page.includes(`<meta property="og:url" content="${origin}/listings/${listing._id}">`));
    const sm = (await c.get("/sitemap.xml", PROXY)).text;
    const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    assert.ok(locs.length >= 10);
    assert.ok(locs.every((l) => l.startsWith(`${origin}/`)), "every <loc> is https");
    assert.ok(locs.includes(`${origin}/listings/${listing._id}`));
    assert.ok(locs.includes(`${origin}/listings?category=Beach`));
    const robots = (await c.get("/robots.txt", PROXY)).text;
    assert.match(robots, new RegExp(`Sitemap: ${origin}/sitemap.xml`));
    assert.match(robots, /Disallow: \/trips/);
});

test("every page has og:image + twitter:image (default branded image) and it's a real 1200x630 PNG", async (t) => {
    if (h.skip(t)) return;
    for (const p of ["/", "/listings", "/login", "/signup", "/privacy"]) {
        const html = (await c.get(p, PROXY)).text;
        assert.match(html, /<meta property="og:image" content="https:\/\/wanderlust-ashy-five\.vercel\.app\/og-default\.png">/, p);
        assert.match(html, /<meta name="twitter:image" content="https:\/\/wanderlust-ashy-five\.vercel\.app\/og-default\.png">/, p);
    }
    const png = fs.readFileSync(path.join(__dirname, "..", "public", "og-default.png"));
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 630);
    // listing pages use their own photo, resized for sharing
    assert.match((await c.get(`/listings/${listing._id}`)).text, /og:image" content="https:\/\/images\.unsplash\.com[^"]*w=1200/);
});

test("structured data: WebSite+SearchAction, LodgingBusiness (rating, offers, geo), BreadcrumbList — and it can't break out of its script tag", async (t) => {
    if (h.skip(t)) return;
    const home = ldBlocks((await c.get("/", PROXY)).text);
    const site = home.find((b) => b["@type"] === "WebSite");
    assert.equal(site.potentialAction["@type"], "SearchAction");
    assert.equal(site.potentialAction.target.urlTemplate, "https://wanderlust-ashy-five.vercel.app/listings?q={search_term_string}");

    const html = (await c.get(`/listings/${listing._id}`, PROXY)).text;
    assert.ok(!/<script>alert\(1\)/.test(html), "hostile title must not inject a script");
    const blocks = ldBlocks(html);
    const lodging = blocks.find((b) => b["@type"] === "LodgingBusiness");
    assert.equal(lodging.aggregateRating.ratingValue, 4.5);
    assert.equal(lodging.aggregateRating.reviewCount, 2);
    assert.equal(lodging.offers.price, 1000);
    assert.equal(lodging.offers.priceCurrency, "INR");
    assert.deepEqual([lodging.geo.longitude, lodging.geo.latitude], [73.8, 15.5]);
    assert.equal(lodging.address.addressLocality, "Goa");
    assert.equal(lodging.url, `https://wanderlust-ashy-five.vercel.app/listings/${listing._id}`);
    assert.equal(lodging.amenityFeature.length, 2);
    const crumbs = blocks.find((b) => b["@type"] === "BreadcrumbList").itemListElement;
    assert.deepEqual(crumbs.map((x) => x.position), [1, 2, 3, 4]);
    assert.equal(crumbs[3].name, listing.title);
    // no rating block for a listing without reviews
    const bare = await h.listing(host, { title: "No reviews here" });
    assert.ok(!ldBlocks((await c.get(`/listings/${bare._id}`)).text).find((b) => b["@type"] === "LodgingBusiness").aggregateRating);
});

test("noindex only on search/filter variants, not on the main list or category pages", async (t) => {
    if (h.skip(t)) return;
    const robots = async (p) => ((await c.get(p)).text.match(/<meta name="robots" content="([^"]*)"/) || [])[1];
    assert.equal(await robots("/listings"), undefined);
    assert.equal(await robots("/listings?category=Beach"), undefined);
    assert.equal(await robots("/listings?page=2"), undefined);
    assert.equal(await robots("/listings?q=goa"), "noindex, follow");
    assert.equal(await robots("/listings?sort=price_asc"), "noindex, follow");
    assert.equal(await robots("/listings?minPrice=5"), "noindex, follow");
});

test("CSP forbids inline scripts/handlers and the rendered HTML contains none", async (t) => {
    if (h.skip(t)) return;
    const res = await c.get("/");
    const csp = res.headers.get("content-security-policy");
    assert.match(csp, /script-src-attr 'none'/);
    assert.ok(!/script-src [^;]*'unsafe-inline'/.test(csp));
    assert.match(csp, /object-src 'none'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.ok(!/fonts\.googleapis|fonts\.gstatic/.test(csp), "fonts are self-hosted");
    assert.equal(res.headers.get("x-powered-by"), null);
    for (const p of ["/", "/listings", `/listings/${listing._id}`, "/login", "/signup", "/forgot"]) {
        const html = (await c.get(p)).text;
        assert.ok(!/\son(error|load|click|input|change|submit)\s*=/i.test(html), `inline handler on ${p}`);
        assert.ok(!/href="javascript:/i.test(html), p);
        assert.ok(!/<script>(?!\s*<)/.test(html.replace(/<script type="application\/(ld\+)?json"[^]*?<\/script>/g, "")), `inline <script> on ${p}`);
    }
});

test("templates only use unescaped output (<%-) for trusted helpers", () => {
    const allowed = /<%-\s*(include\(|body\b|icon\(|avatar\(|json\(|block\()/;
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
    const offenders = [];
    for (const file of walk(path.join(__dirname, "..", "src", "views"))) {
        fs.readFileSync(file, "utf8").split("\n").forEach((line, i) => {
            for (const m of line.matchAll(/<%-[^%]*%>/g)) if (!allowed.test(m[0])) offenders.push(`${path.relative(process.cwd(), file)}:${i + 1} ${m[0]}`);
        });
    }
    assert.deepEqual(offenders, []);
});

test("performance markup: hashed immutable assets, no Leaflet up front, responsive lazy images", async (t) => {
    if (h.skip(t)) return;
    const page = (await c.get("/listings")).text;
    const css = page.match(/href="(\/css\/main\.css\?v=[a-f0-9]{10})"/)[1];
    const asset = await c.get(css);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get("cache-control"), /max-age=31536000, immutable/);
    assert.equal((await c.get("/fonts/plus-jakarta-sans-latin.woff2")).status, 200);
    assert.match(page, /rel="preload" href="\/fonts\/plus-jakarta-sans-latin\.woff2" as="font"/);
    assert.ok(!page.includes("fonts.googleapis.com"));

    for (const p of ["/listings", `/listings/${listing._id}`]) {
        const html = (await c.get(p)).text;
        assert.ok(!/leaflet\.(js|css)/.test(html), `${p} must not load Leaflet until a map is opened`);
    }
    // card images: explicit size, responsive srcset on resizable hosts, only the top ones are eager
    for (let i = 0; i < 5; i++) await h.listing(host, { title: `Img ${i}`, image: { url: "https://images.unsplash.com/photo-1?w=800" } });
    const imgs = [...(await c.get("/listings")).text.matchAll(/<img src="[^"]*unsplash[^>]*>/g)].map((m) => m[0]).slice(0, 6);
    assert.ok(imgs.length >= 5);
    imgs.forEach((tag) => assert.match(tag, /width="640" height="480"/));
    imgs.forEach((tag) => assert.match(tag, /srcset="[^"]*320w[^"]*960w"/));
    assert.match(imgs[0], /fetchpriority="high"/);
    assert.match(imgs[4], /loading="lazy"/);
    // detail hero is the LCP image
    assert.match((await c.get(`/listings/${listing._id}`)).text, /<img src="[^"]*"[^>]*fetchpriority="high" loading="eager"/);
});

test("content is visible by default (scroll-reveal never hides it without JS)", () => {
    const css = fs.readFileSync(path.join(__dirname, "..", "public", "css", "main.css"), "utf8");
    assert.ok(!/(^|\n)\.reveal\s*\{[^}]*opacity:\s*0/.test(css), ".reveal must not be hidden by default");
    assert.match(css, /\.js \.reveal\.is-pending\s*\{[^}]*opacity:\s*0/);
    assert.match(css, /reveal-failsafe/);
    assert.match(css, /prefers-reduced-motion/);
    const home = fs.readFileSync(path.join(__dirname, "..", "src", "views", "pages", "home.ejs"), "utf8");
    const hero = home.slice(home.indexOf('<section class="hero">'), home.indexOf("</section>"));
    assert.ok(!/class="[^"]*\breveal\b/.test(hero), "the hero (LCP) must not use the reveal animation");
});

test("error handler: no stack traces or internals in 5xx responses, JSON for API clients", () => {
    const run = ({ err, accept = "text/html" }) => {
        const out = { logged: false };
        const origError = console.error;
        console.error = () => { out.logged = true; };
        const res = {
            locals: {}, headersSent: false,
            status(s) { out.status = s; return this; },
            render(view, locals) { out.view = view; out.locals = locals; },
            json(b) { out.json = b; },
        };
        const req = { path: "/x", protocol: "https", host: "h.test", get: (k) => (k === "accept" ? accept : undefined), xhr: false };
        try { errorHandler(err, req, res, () => {}); } finally { console.error = origError; }
        return out;
    };
    const boom = new Error("MongoServerError: connection to 10.0.0.5:27017 refused at /app/secret/db.js:42");
    let o = run({ err: boom });
    assert.equal(o.status, 500);
    assert.ok(o.logged, "server-side logging still happens");
    assert.ok(!JSON.stringify(o.locals).includes("10.0.0.5") && !JSON.stringify(o.locals).includes("db.js"));
    assert.match(o.locals.message, /Something went wrong on our side/);
    o = run({ err: boom, accept: "application/json" });
    assert.deepEqual(Object.keys(o.json), ["error"]);
    assert.ok(!o.json.error.includes("10.0.0.5"));
    const cast = Object.assign(new Error("Cast to ObjectId failed for value 'abc' at path _id"), { name: "CastError" });
    o = run({ err: cast });
    assert.equal(o.status, 404);
    assert.ok(!o.locals.message.includes("Cast"));
    assert.equal(run({ err: Object.assign(new Error("dup"), { code: 11000 }) }).status, 409);
});
