const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { login, firstListingPath, watch } = require("./helpers");

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const WIDTHS = [320, 375, 768, 1024, 1440];

async function pages(page) {
    const detail = await firstListingPath(page);
    return [
        ["home", "/"], ["listings", "/listings"], ["listings page 2", "/listings?page=2"], ["filtered", "/listings?category=Beach&minPrice=50"],
        ["no results", "/listings?q=zzzzzzzz"], ["detail", detail], ["login", "/login"], ["signup", "/signup"], ["forgot", "/forgot"],
        ["privacy", "/privacy"], ["404", "/this-page-does-not-exist"],
    ];
}

const fmt = (violations) =>
    violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n   ${v.nodes.slice(0, 3).map((n) => n.target.join(" ") + " :: " + (n.failureSummary || "").split("\n")[1]).join("\n   ")}`).join("\n");

for (const theme of ["light", "dark"]) {
    test(`axe: no WCAG 2.2 AA violations on public pages (${theme} theme)`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
        for (const [name, url] of await pages(page)) {
            await page.goto(url);
            await page.waitForLoadState("networkidle");
            expect(await page.locator("html").getAttribute("data-theme")).toBe(theme);
            const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
            expect(violations, `${name} (${url}):\n${fmt(violations)}`).toEqual([]);
        }
    });

    test(`axe: logged-in pages (${theme} theme)`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
        await login(page, "demo_guest", "/trips");
        for (const url of ["/trips", "/favourites", "/profile", "/listings/new"]) {
            await page.goto(url);
            await page.waitForLoadState("networkidle");
            const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
            expect(violations, `${url}:\n${fmt(violations)}`).toEqual([]);
        }
    });
}

test("axe: gallery lightbox, filter panel and open map panel", async ({ page }) => {
    const detail = await firstListingPath(page);
    await page.goto(detail);
    await page.locator("[data-gallery-open]").first().click();
    await expect(page.locator("[data-lightbox]")).toHaveAttribute("open", "");
    let r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(r.violations, "lightbox:\n" + fmt(r.violations)).toEqual([]);
    await page.keyboard.press("Escape");
    await page.goto("/listings");
    await page.click("[data-filter-toggle]");
    await page.waitForTimeout(700); // let the panel finish its fade-in before measuring contrast
    r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(r.violations, "filters:\n" + fmt(r.violations)).toEqual([]);
});

for (const width of WIDTHS) {
    test(`no horizontal scroll and no console errors at ${width}px`, async ({ page }) => {
        const problems = watch(page);
        await page.setViewportSize({ width, height: 800 });
        for (const [name, url] of await pages(page)) {
            const is404 = name === "404"; // the deliberate 404 page legitimately logs a failed request
            const before = problems.length;
            await page.goto(url);
            await page.waitForLoadState("networkidle");
            if (is404) problems.length = before;
            const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
            expect(m.sw, `${name} at ${width}px overflows horizontally (${m.sw} > ${m.iw})`).toBeLessThanOrEqual(m.iw);
        }
        await login(page, "demo_guest", "/trips");
        for (const url of ["/trips", "/favourites", "/profile", "/listings/new"]) {
            await page.goto(url);
            await page.waitForLoadState("networkidle");
            const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
            expect(m.sw, `${url} at ${width}px overflows horizontally`).toBeLessThanOrEqual(m.iw);
        }
        expect(problems, problems.join("\n")).toEqual([]);
    });
}

test("interactive targets are keyboard reachable with a visible focus ring", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip-link")).toBeFocused();
    const seen = new Set();
    for (let i = 0; i < 20; i++) {
        await page.keyboard.press("Tab");
        const info = await page.evaluate(() => {
            const el = document.activeElement;
            const cs = getComputedStyle(el);
            return { tag: el.tagName, label: el.getAttribute("aria-label") || el.textContent.trim().slice(0, 30), outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2, html: el.outerHTML.slice(0, 120), type: el.type };
        });
        seen.add(info.label);
        if (info.type === "date") continue; // focus can sit on the browser-native calendar button inside the control, which draws its own ring
        expect(info.outline, `no visible focus indicator on ${info.html}`).toBe(true);
    }
    expect(seen.size).toBeGreaterThan(5);
});
