// The redesigned React screens: accessibility (both themes), small screens, console errors,
// and the main interactions. Needs `npm run build:client` first.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { PASSWORD, watch } = require("./helpers");

test.skip(!fs.existsSync(path.join(__dirname, "..", "client", "dist", "index.html")), "run `npm run build:client` first");

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PUBLIC = [
    ["home", "/app/", "Go somewhere that stays with you"],
    ["explore", "/app/explore", "Find your next destination"],
    ["destination", "/app/destinations/kyoto", "Kyoto"],
    ["assistant", "/app/assistant?prompt=4%20days%20in%20Kyoto", "Plan a trip"],
];
const SHOTS = process.env.SHOTS_DIR;

async function signIn(page) {
    await page.goto("/app/login");
    await page.getByLabel("Username or email").fill("demo_guest");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("heading", { name: /^Welcome/ })).toBeVisible();
}

// Waits for data, loads lazy images and lets entrance animations finish.
async function settle(page, heading) {
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.locator(".skeleton")).toHaveCount(0);
    for (const img of await page.locator("img[loading=lazy]").all()) await img.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished)));
}

async function check(page, name, heading) {
    await settle(page, heading);
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).exclude(".leaflet-container").analyze();
    const summary = violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`);
    expect(summary, `${name}: ${summary.join("\n")}`).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}

for (const theme of ["light", "dark"]) {
    for (const [size, width, height] of [["desktop", 1440, 900], ["mobile", 320, 700]]) {
        test(`screens: ${theme}, ${size}`, async ({ page }) => {
            test.setTimeout(150_000);
            await page.setViewportSize({ width, height });
            await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
            const problems = watch(page);
            const visit = async (name, url, heading) => {
                if (url) await page.goto(url);
                await check(page, name, heading);
                if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}-${theme}-${size}.png`), fullPage: true });
            };
            for (const [name, url, heading] of PUBLIC) await visit(name, url, heading);
            await signIn(page);
            await visit("dashboard", null, /^Welcome/);
            expect(problems, problems.join("\n")).toEqual([]);
        });
    }
}

test("search from the home page, save a destination and see it on the dashboard", async ({ page }) => {
    const problems = watch(page);
    await signIn(page);
    await page.goto("/app/");
    await page.getByLabel("Where to?").fill("japan");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/explore\?q=japan$/);
    await page.getByRole("link", { name: "Kyoto" }).click();

    const save = page.getByRole("button", { name: /^Saved?$/ });
    if ((await save.getAttribute("aria-pressed")) === "true") await save.click();
    await expect(save).toHaveAttribute("aria-pressed", "false");
    await save.click();
    await expect(page.getByText("Kyoto saved to your dashboard")).toBeVisible();

    await page.getByRole("button", { name: "View photo: Kyoto, Japan" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(page.getByRole("region", { name: "Saved places" }).getByRole("link", { name: "Kyoto" })).toBeVisible();
    expect(problems, problems.join("\n")).toEqual([]);
});

test("planner outlines days from a message; the mobile menu works", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await page.goto("/app/");
    await page.getByRole("button", { name: "Menu" }).click();
    await page.getByRole("link", { name: "WanderAI", exact: true }).click();
    await expect(page.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");

    await page.getByLabel("Message WanderAI").fill("2 full days in Rome");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("log")).toContainText("Here is a 2-day full outline for Rome.");
    await expect(page.getByRole("button", { name: "Day 2" })).toBeVisible();
    await expect(page.getByLabel("Destination")).toHaveValue("rome");
});
