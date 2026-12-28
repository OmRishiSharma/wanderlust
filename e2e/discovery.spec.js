// Destination discovery: autocomplete, filters, pagination, favourites and reviews.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { PASSWORD, watch } = require("./helpers");

test.skip(!fs.existsSync(path.join(__dirname, "..", "client", "dist", "index.html")), "run `npm run build:client` first");

const cards = (page) => page.locator("ul.grid > li .dest-title a");

test("autocomplete works from the keyboard", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/app/");
    const box = page.getByRole("combobox", { name: "Where to?" });
    await box.fill("ky");
    await expect(page.getByRole("option", { name: "Kyoto Japan" })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
    await box.press("ArrowDown");
    await box.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Kyoto" })).toBeVisible();
    expect(problems, problems.join("\n")).toEqual([]);
});

test("filters combine, live in the URL and clear; results are paged", async ({ page }) => {
    await page.goto("/app/explore");
    await expect(page.getByRole("status").filter({ hasText: "50 destinations" })).toBeVisible();
    await expect(cards(page)).toHaveCount(12);
    const firstPage = await cards(page).allTextContents();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(cards(page)).toHaveCount(12);
    expect((await cards(page).allTextContents()).filter((n) => firstPage.includes(n))).toEqual([]);

    await page.getByLabel("Country").selectOption("India"); // a new filter returns to page 1
    await expect(page).not.toHaveURL(/page=/);
    await expect(cards(page)).toHaveCount(12); // 20 in India, 12 to a page
    await page.getByLabel("Daily budget").selectOption("5000");
    await page.getByLabel("Good time to go").selectOption("s:jun-aug");
    await page.getByLabel("Rating").selectOption("3");
    await expect(page).toHaveURL(/country=India&maxCost=5000&season=jun-aug&minRating=3/);
    await page.reload();
    await expect(page.getByLabel("Daily budget")).toHaveValue("5000");
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(cards(page)).toHaveCount(12);
});

test("save from a card, then review a place and delete the review", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/app/explore");
    await page.getByRole("button", { name: "Save Kyoto" }).click();
    await expect(page).toHaveURL(/\/app\/login$/); // signed out: asked to log in first
    await page.getByRole("link", { name: "Sign up" }).click();
    // the login form stays up for a moment after the click, and it has a "Username or email" box
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    const name = `trip_${Date.now()}`;
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Email").fill(`${name}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page).toHaveURL(/\/app\/explore$/); // back where they were

    await page.getByRole("link", { name: "Explore", exact: true }).click();
    const heart = page.getByRole("button", { name: "Save Bali" });
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(heart).toHaveAttribute("aria-pressed", "true");
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "false");

    await page.goto("/app/destinations/rome");
    await page.getByLabel("Your rating", { exact: true }).selectOption("4");
    await page.getByLabel("Your experience").fill("Walk everywhere and start early.");
    await page.getByRole("button", { name: "Post review" }).click();
    await expect(page.getByText("Walk everywhere and start early.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Post review" })).toBeHidden();
    await page.getByRole("button", { name: `Delete review by ${name}` }).click();
    await expect(page.getByText("Walk everywhere and start early.")).toBeHidden();

    await page.getByLabel("Trip length").selectOption("3");
    await expect(page.getByRole("row", { name: /Total/ })).toContainText("39,000");
    await page.getByRole("button", { name: "Nearby places" }).click();
    await expect(page.getByRole("region", { name: "Map of nearby around Rome" })).toBeVisible();
    expect(problems, problems.join("\n")).toEqual([]);
});
