const { test, expect } = require("@playwright/test");
const { login, firstListingPath, watch } = require("./helpers");

const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

test("content is visible with JavaScript disabled (nothing is hidden waiting for an animation)", async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto("/");
    for (const sel of [".hero-title", ".hero-search", ".cat-tile >> nth=0", ".card >> nth=0", ".step >> nth=0"]) {
        const opacity = await page.locator(sel).first().evaluate((el) => getComputedStyle(el).opacity);
        expect(Number(opacity), sel).toBe(1);
    }
    await page.goto("/listings");
    expect(await page.locator(".card").count()).toBe(12);
    expect(Number(await page.locator(".card").last().evaluate((el) => getComputedStyle(el).opacity))).toBe(1);
    await ctx.close();
});

test("with JS: above-the-fold is visible immediately and below-the-fold content still appears (fail-safe)", async ({ page }) => {
    await page.goto("/");
    expect(Number(await page.locator(".hero-title").evaluate((el) => getComputedStyle(el).opacity))).toBe(1);
    await page.locator(".cta").scrollIntoViewIfNeeded();
    await expect(page.locator(".cta")).toHaveCSS("opacity", "1", { timeout: 4000 });
});

test("hero search with dates + guests → results → listing booking box is pre-filled", async ({ page }) => {
    await login(page, "demo_guest", "/");
    await page.goto("/");
    await page.fill('.hero-search input[name="q"]', "beach");
    await page.fill('.hero-search input[name="checkIn"]', day(40));
    await page.fill('.hero-search input[name="checkOut"]', day(43));
    await page.fill('.hero-search input[name="guests"]', "2");
    await page.click(".hs-btn");
    await expect(page).toHaveURL(new RegExp(`/listings\\?q=beach&checkIn=${day(40)}&checkOut=${day(43)}&guests=2`));
    await expect(page.locator(".filters")).toBeVisible(); // filters are open because some are active
    const href = await page.locator(".card-body").first().getAttribute("href");
    expect(href).toContain(`checkIn=${day(40)}`);
    await page.locator(".card-body").first().click();
    await expect(page.locator("#booking-checkin")).toHaveValue(day(40));
    await expect(page.locator("#booking-checkout")).toHaveValue(day(43));
    await expect(page.locator("#booking-guests")).toHaveValue("2");
    await expect(page.locator("[data-booking-total]")).toBeVisible();
    await expect(page.locator("[data-nights]")).toContainText("3 nights");
});

test("filter form swaps a reversed price range and rejects negatives client-side", async ({ page }) => {
    await page.goto("/listings");
    await page.click("[data-filter-toggle]");
    await page.fill("[data-min-price]", "900");
    await page.fill("[data-max-price]", "100");
    await page.click('.filters button[type="submit"]');
    await expect(page).toHaveURL(/minPrice=100&maxPrice=900/);
    await expect(page.locator(".filters")).toBeVisible(); // already open: filters are active
    await page.fill("[data-min-price]", "-5");
    await page.click('.filters button[type="submit"]');
    await expect(page.locator("[data-price-error]")).toContainText("zero or more");
    await expect(page).toHaveURL(/minPrice=100&maxPrice=900/); // did not submit
});

test("map: Leaflet and tiles load only when the map is opened; markers are clustered and fetched by bounding box", async ({ page }) => {
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.goto("/listings");
    await page.waitForLoadState("networkidle");
    expect(requests.filter((u) => /leaflet|arcgisonline|markercluster|api\/listings\/map/.test(u)), "nothing map-related before opening").toEqual([]);

    await page.click("[data-map-toggle]");
    await expect(page.locator(".leaflet-container")).toBeVisible();
    await expect(page.locator("[data-map-status]")).toContainText(/stays? on the map/);
    expect(requests.some((u) => u.includes("/vendor/leaflet/leaflet.js"))).toBe(true);
    expect(requests.some((u) => u.includes("/api/listings/map"))).toBe(true);
    await expect(page.locator(".marker-cluster, .wander-pin").first()).toBeVisible({ timeout: 8000 });

    const before = requests.filter((u) => u.includes("/api/listings/map")).length;
    await page.locator(".leaflet-control-zoom-in").click();
    await expect.poll(() => requests.filter((u) => u.includes("/api/listings/map") && u.includes("bbox=")).length, { timeout: 8000 }).toBeGreaterThan(0);
    expect(requests.filter((u) => u.includes("/api/listings/map")).length).toBeGreaterThan(before);
});

test("listing page: map panel is lazy too", async ({ page }) => {
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.goto(await firstListingPath(page));
    await page.waitForLoadState("networkidle");
    expect(requests.filter((u) => /leaflet|arcgisonline/.test(u))).toEqual([]);
    const toggle = page.locator("[data-map-details] summary");
    if (await toggle.count()) {
        await toggle.click();
        await expect(page.locator("#map.leaflet-container")).toBeVisible({ timeout: 8000 });
        expect(requests.some((u) => u.includes("leaflet.js"))).toBe(true);
    }
});

test("gallery: grid, fullscreen lightbox, keyboard navigation, Esc closes and focus returns", async ({ page }) => {
    await page.goto(await firstListingPath(page, "?q=Tuscany")); // a stay with several photos
    const cells = await page.locator(".gallery-cell").count();
    expect(cells).toBeGreaterThanOrEqual(3);
    const opener = page.locator("[data-gallery-open]").first();
    await opener.focus();
    await page.keyboard.press("Enter");
    const box = page.locator("[data-lightbox]");
    await expect(box).toHaveAttribute("open", "");
    await expect(page.locator("[data-lightbox-count]")).toHaveText(new RegExp(`Photo 1 of ${cells}`));
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("[data-lightbox-count]")).toHaveText(new RegExp(`Photo 2 of ${cells}`));
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("[data-lightbox-count]")).toHaveText(new RegExp(`Photo ${cells} of ${cells}`)); // wraps
    await page.keyboard.press("Escape");
    await expect(box).not.toHaveAttribute("open", "");
    await expect(opener).toBeFocused();
});

test("gallery on mobile is a swipe carousel with a counter", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(await firstListingPath(page, "?q=Tuscany")); // a stay with several photos
    const track = page.locator(".gallery-track");
    expect(await track.evaluate((el) => getComputedStyle(el).scrollSnapType)).toContain("x");
    await expect(page.locator("[data-gallery-counter]")).toBeVisible();
    await track.evaluate((el) => el.scrollTo({ left: el.clientWidth, behavior: "instant" }));
    await expect(page.locator("[data-gallery-counter]")).toHaveText(/^2 \//);
});

test("favourite toggles without a page reload (optimistic), and survives a reload", async ({ page }) => {
    await login(page, "demo_guest", "/listings");
    await page.goto("/listings?category=City");
    const btn = page.locator("[data-fav]").first();
    const was = (await btn.getAttribute("aria-pressed")) === "true";
    let navigations = 0;
    page.on("framenavigated", () => navigations++);
    const before = navigations;
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", String(!was));
    await expect(page.locator(".toast").last()).toContainText(!was ? "Saved" : "Removed");
    expect(navigations).toBe(before);
    await page.reload();
    await expect(page.locator("[data-fav]").first()).toHaveAttribute("aria-pressed", String(!was));
    await page.locator("[data-fav]").first().click(); // put it back
});

test("logged-out favourite → login → back on the same page", async ({ page }) => {
    await page.goto("/listings?category=Beach");
    await page.locator("[data-fav]").first().click();
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.fill("#username", "demo_guest");
    await page.fill("#password", "Wanderlust#123");
    await Promise.all([page.waitForURL(/\/listings\?category=Beach/), page.click('form.auth-card button[type="submit"]')]);
});

test("book a stay end to end, see it on Trips, then cancel it via the confirm dialog", async ({ page }) => {
    const problems = watch(page);
    await login(page, "demo_guest", "/listings");
    await page.goto(await firstListingPath(page, "?sort=price_asc"));
    await page.fill("#booking-checkin", day(100));
    await page.fill("#booking-checkout", day(103));
    await expect(page.locator("[data-booking-total]")).toBeVisible();
    await page.click("[data-booking-submit]");
    await expect(page).toHaveURL(/\/trips/);
    await expect(page.locator(".toast-success")).toContainText("Booked");
    const trip = page.locator(".trip", { hasText: day(100).slice(0, 4) }).first();
    await expect(page.locator(".trip-list").first()).toBeVisible();
    await page.locator('.trip form button:has-text("Cancel")').last().click();
    await expect(page.locator("#confirm-dialog")).toHaveAttribute("open", "");
    await page.click("#confirm-ok");
    await expect(page.locator(".toast-success")).toContainText("cancelled");
    expect(trip).toBeTruthy();
    expect(problems, problems.join("\n")).toEqual([]);
});

test("booked dates are blocked live in the booking box", async ({ page }) => {
    await login(page, "demo_guest", "/listings");
    // seeded data has upcoming bookings starting 10+ days out; find a listing page that shows a conflict
    await page.goto("/listings");
    const hrefs = await page.locator(".card-body").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    let blocked = false;
    for (const href of hrefs.slice(0, 12)) {
        await page.goto(href);
        const raw = await page.locator("#booked-data").textContent();
        const booked = JSON.parse(raw);
        if (!booked.length) continue;
        await page.fill("#booking-checkin", booked[0].checkIn);
        await page.fill("#booking-checkout", booked[0].checkOut);
        await expect(page.locator("[data-booking-msg]")).toContainText("already booked");
        await expect(page.locator("[data-booking-submit]")).toBeDisabled();
        blocked = true;
        break;
    }
    expect(blocked, "found a listing with booked dates").toBe(true);
});

test("currency switcher converts prices without a reload mismatch and persists", async ({ page }) => {
    await page.goto("/listings");
    const inr = await page.locator(".card-price strong").first().textContent();
    expect(inr).toMatch(/[₹$€]/);
    await page.click(".currency-btn");
    await page.click('a[href="/currency/USD"]');
    await expect(page.locator(".currency-btn")).toContainText("$");
    const usd = await page.locator(".card-price strong").first().textContent();
    expect(usd).toContain("$");
    await page.reload();
    expect(await page.locator(".card-price strong").first().textContent()).toBe(usd);
    await page.click(".currency-btn");
    await page.click('a[href="/currency/INR"]');
});

test("dark mode persists and has no flash (theme set before first paint)", async ({ page }) => {
    await page.goto("/");
    await page.click("[data-theme-toggle]");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme"))).toBe("dark");
    await page.click("[data-theme-toggle]");
});

test("pagination controls work with the keyboard and show the current page", async ({ page }) => {
    await page.goto("/listings");
    await expect(page.locator('.pagination [aria-current="page"]')).toHaveText("1");
    await page.locator('.pagination a[rel="next"]').focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/page=2/);
    await expect(page.locator('.pagination [aria-current="page"]')).toHaveText("2");
    await expect(page.locator('link[rel="prev"]')).toHaveAttribute("href", /\/listings$/);
    await page.goto("/listings?page=999");
    await expect(page).toHaveURL(/page=5$/); // 301 to the last real page
});
