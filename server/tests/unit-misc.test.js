process.env.NODE_ENV = "test";
const test = require("node:test");
const assert = require("node:assert/strict");
const { safeNext, absoluteUrl, baseUrl } = require("../src/utils/url");
const { clean } = require("../src/middleware/sanitize");
const { convert, format, FALLBACK_RATES } = require("../src/services/currency");
const { imgSrc, imgSrcset } = require("../src/utils/images");
const { sniff } = require("../src/services/storage");
const { createToken, hash } = require("../src/modules/auth/tokens");
const { icon, json, avatar, esc } = require("../src/utils/helpers");

test("safeNext allows only same-site relative paths (no open redirects)", () => {
    assert.equal(safeNext("/trips"), "/trips");
    assert.equal(safeNext("/listings?q=a&page=2#x"), "/listings?q=a&page=2#x");
    for (const evil of ["//evil.com", "/\\evil.com", "https://evil.com", "http://x", "javascript:alert(1)", "evil.com", "", "/a\nb", "/%0d%0a" + "x".repeat(600), undefined, null, 42, {}]) {
        assert.equal(safeNext(evil, "/safe"), "/safe", String(evil).slice(0, 30));
    }
    assert.equal(safeNext("/ok", "/safe"), "/ok");
});

test("absoluteUrl prefers BASE_URL and otherwise uses the proxied protocol + host", () => {
    const req = { protocol: "https", host: "wanderlust-ashy-five.vercel.app", get: () => "ignored" };
    assert.equal(baseUrl(req), "https://wanderlust-ashy-five.vercel.app");
    assert.equal(absoluteUrl(req, "/listings?page=2"), "https://wanderlust-ashy-five.vercel.app/listings?page=2");
    assert.equal(absoluteUrl(req, "x"), "https://wanderlust-ashy-five.vercel.app/x");
});

test("sanitize strips operator-like keys at any depth", () => {
    const dirty = { a: 1, $where: "x", "b.c": 2, listing: { title: "ok", $ne: 1, nested: { "$gt": 1, keep: true } }, list: [{ $x: 1, y: 2 }], __proto__: { polluted: true } };
    const cleaned = clean(JSON.parse(JSON.stringify(dirty)));
    assert.deepEqual(cleaned, { a: 1, listing: { title: "ok", nested: { keep: true } }, list: [{ y: 2 }] });
    assert.equal(({}).polluted, undefined);
});

test("currency conversion + formatting", () => {
    assert.equal(convert(100, "INR", "INR"), 100);
    assert.ok(Math.abs(convert(FALLBACK_RATES.INR, "INR", "USD") - 1) < 1e-9);
    assert.ok(Math.abs(convert(100, "USD", "EUR") - 100 * FALLBACK_RATES.EUR) < 1e-9);
    assert.equal(convert(5, "XXX", "INR"), 5); // unknown currency never throws
    assert.match(format(1234567, "INR"), /₹\s?12,34,567/); // Indian digit grouping
    assert.match(format(1500, "USD"), /\$1,500/);
    assert.match(format(1500, "EUR"), /€1,500/);
});

test("responsive image URLs for Unsplash and Cloudinary", () => {
    const u = "https://images.unsplash.com/photo-1?auto=format&fit=crop&w=800&q=60";
    assert.match(imgSrc(u, 480), /w=480/);
    assert.match(imgSrc(u, 480), /auto=format/);
    assert.equal(imgSrcset(u, [320, 640]).split(", ").length, 2);
    assert.match(imgSrcset(u, [320]), / 320w$/);
    const c = "https://res.cloudinary.com/demo/image/upload/v1/wanderlust/a.jpg";
    assert.match(imgSrc(c, 640), /\/upload\/f_auto,q_auto,c_limit,w_640\/v1/);
    assert.equal(imgSrcset("/uploads/local.jpg"), ""); // can't resize local files
    assert.equal(imgSrc("/uploads/local.jpg", 400), "/uploads/local.jpg");
});

test("sniff recognises real images by magic bytes, not by claimed type", () => {
    const pad = Buffer.alloc(16);
    assert.equal(sniff(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), pad])), "image/jpeg");
    assert.equal(sniff(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pad])), "image/png");
    assert.equal(sniff(Buffer.concat([Buffer.from("GIF89a"), pad])), "image/gif");
    assert.equal(sniff(Buffer.concat([Buffer.from("RIFF"), Buffer.from([1, 2, 3, 4]), Buffer.from("WEBP"), pad])), "image/webp");
    assert.equal(sniff(Buffer.from("<?php echo 'not an image'; ?> padding padding")), null);
    assert.equal(sniff(Buffer.from("<svg onload=alert(1)></svg>................")), null);
    assert.equal(sniff(Buffer.alloc(3)), null);
});

test("one-time tokens are random, expiring, and only their hash is stored", () => {
    const a = createToken(1000);
    const b = createToken(1000);
    assert.notEqual(a.token, b.token);
    assert.equal(a.token.length, 64);
    assert.equal(a.hash, hash(a.token));
    assert.notEqual(a.hash, a.token);
    assert.ok(a.expires > new Date() && a.expires < new Date(Date.now() + 5000));
});

test("view helpers escape their output", () => {
    assert.equal(esc(`<img onerror="x">&'`), "&lt;img onerror=&quot;x&quot;&gt;&amp;&#39;");
    assert.ok(!icon("heart", `"><script>`).includes("<script>"));
    assert.ok(!json({ t: "</script><script>alert(1)" }).includes("</script>"));
    assert.ok(!avatar({ username: "<b>x</b>" }).includes("<b>"));
    assert.ok(avatar({ username: "maya", avatar: { url: "https://res.cloudinary.com/x/image/upload/a.jpg" } }).startsWith("<img"));
});
