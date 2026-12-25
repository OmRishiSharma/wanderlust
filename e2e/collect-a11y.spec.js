// Diagnostic: lists every distinct axe violation across all pages + both themes (does not fail).
//   npx playwright test e2e/collect-a11y.spec.js
const { test } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { login, firstListingPath } = require("./helpers");

test("collect axe violations", async ({ page }) => {
    test.setTimeout(240_000);
    const found = new Map();
    const run = async (label, url) => {
        await page.goto(url);
        await page.waitForLoadState("networkidle");
        const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        for (const v of violations) for (const n of v.nodes) {
            const key = `${v.id} | ${n.target.join(" ")} | ${((n.failureSummary || "").split("\n")[1] || "").trim().slice(0, 110)}`;
            if (!found.has(key)) found.set(key, new Set());
            found.get(key).add(label);
        }
    };
    const detail = await firstListingPath(page);
    for (const theme of ["light", "dark"]) {
        await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
        const pubs = [["home", "/"], ["listings", "/listings"], ["filtered", "/listings?category=Beach"], ["empty", "/listings?q=zzzzzzzz"], ["detail", detail], ["login", "/login"], ["signup", "/signup"], ["forgot", "/forgot"], ["404", "/nope"]];
        for (const [l, u] of pubs) await run(`${theme}:${l}`, u);
    }
    await login(page, "demo_guest", "/trips");
    for (const theme of ["light", "dark"]) {
        await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
        await page.evaluate((t) => localStorage.setItem("theme", t), theme);
        for (const u of ["/trips", "/favourites", "/profile", "/listings/new"]) await run(`${theme}:${u}`, u);
    }
    console.log("\n=== DISTINCT AXE VIOLATIONS ===");
    for (const [k, where] of found) console.log(`${k}\n      on: ${[...where].slice(0, 6).join(", ")}${where.size > 6 ? " +" + (where.size - 6) : ""}`);
    console.log(`=== ${found.size} distinct ===`);
});
