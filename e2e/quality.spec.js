// Load performance budgets, keyboard use and reduced motion, on the built React app.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { test, expect } = require("@playwright/test");

test.skip(!fs.existsSync(path.join(__dirname, "..", "client", "dist", "index.html")), "run `npm run build:client` first");

const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpXNwAAAABJRU5ErkJggg==", "base64");
// photos from other sites would make the numbers depend on the network
const stubPhotos = (page) => page.route(/images\.unsplash\.com|wikimedia\.org|arcgisonline\.com/, (r) => r.fulfill({ contentType: "image/png", body: PIXEL }));

for (const url of ["/app/", "/app/explore", "/app/destinations/goa", "/app/community"]) {
    test(`${url} stays within its load budget on a phone`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await stubPhotos(page);
        await page.addInitScript(() => {
            window.vitals = { lcp: 0, cls: 0 };
            new PerformanceObserver((list) => list.getEntries().forEach((e) => (window.vitals.lcp = e.startTime))).observe({ type: "largest-contentful-paint", buffered: true });
            new PerformanceObserver((list) => list.getEntries().forEach((e) => !e.hadRecentInput && (window.vitals.cls += e.value))).observe({ type: "layout-shift", buffered: true });
        });
        await page.goto(url, { waitUntil: "networkidle" });
        await page.waitForTimeout(500); // late shifts

        const { lcp, cls } = await page.evaluate(() => window.vitals);
        const scripts = await page.evaluate(() => performance.getEntriesByType("resource").filter((r) => r.name.includes("/app/assets/") && r.name.endsWith(".js")).map((r) => new URL(r.name).pathname));
        const kilobytes = scripts.reduce((n, p) => n + zlib.gzipSync(fs.readFileSync(path.join(__dirname, "..", "client", "dist", p.replace("/app/", "")))).length, 0) / 1024;
        console.log(`    ${url}: LCP ${Math.round(lcp)} ms, CLS ${cls.toFixed(3)}, ${Math.round(kilobytes)} kB of script (gzip)`);

        expect(lcp).toBeGreaterThan(0);
        expect(lcp).toBeLessThan(2500);
        expect(cls).toBeLessThan(0.1);
        expect(kilobytes).toBeLessThan(230);
    });
}

test("built files are cached for good and the page itself is not", async ({ page, request }) => {
    const html = await request.get("/app/");
    expect(html.headers()["cache-control"]).toBe("no-cache");
    await page.goto("/app/");
    const script = await page.locator("script[type=module]").getAttribute("src");
    expect((await request.get(script)).headers()["cache-control"]).toContain("immutable");
});

test("the keyboard can skip the menu, use a dialog and come back to where it was", async ({ page }) => {
    await page.goto("/app/login");
    await page.getByLabel("Username or email").fill("demo_guest");
    await page.getByLabel("Password", { exact: true }).fill("Wanderlust#123");
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Account menu")).toBeVisible();

    await page.goto("/app/community");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();

    const opener = page.getByRole("button", { name: "Write a post" });
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Write a post" });
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 12; i++) {
        await page.keyboard.press("Tab");
        // focus stays in the dialog (or in the browser's own bar), never on the page behind it
        expect(await page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement.closest("dialog")))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
});

test("reduced motion: pages change without sliding", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/app/");
    await page.getByRole("navigation").getByRole("link", { name: "Explore" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.effect.getTiming().duration > 1 && a.effect.getKeyframes().some((k) => "transform" in k)).length);
    expect(moving).toBe(0);
    expect(await page.locator("#main > div").evaluate((el) => getComputedStyle(el).transform)).toBe("none");
});
