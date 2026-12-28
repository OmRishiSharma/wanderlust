// WanderAI end to end (against e2e/fake-gemini.js): plan, save, change the saved trip.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { PASSWORD, watch } = require("./helpers");

test.skip(!fs.existsSync(path.join(__dirname, "..", "client", "dist", "index.html")), "run `npm run build:client` first");

const shot = async (page, name) => {
    if (process.env.SHOTS_DIR) await page.screenshot({ path: path.join(process.env.SHOTS_DIR, `${name}.png`), fullPage: true });
};
const audit = async (page) => {
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished)));
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).exclude(".leaflet-container").analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
};

async function ask(page, text) {
    await page.getByLabel("Message WanderAI").fill(text);
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("WanderAI is typing")).toBeAttached();
    await expect(page.getByText("WanderAI is typing")).not.toBeAttached();
}

test("plan with WanderAI, save the trip, then change its second day", async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    const name = `ai_${Date.now()}`;
    await page.goto("/app/assistant");
    await page.getByRole("link", { name: "Sign up" }).click(); // signed out: log in first
    // the login form stays up for a moment after the click, and it has a "Username or email" box
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Email").fill(`${name}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Plan a trip" })).toBeVisible();

    await ask(page, "Plan a 2-day trip to Manali");
    const preview = page.getByRole("region", { name: "Itinerary preview" });
    await expect(preview.getByRole("heading", { name: "Manali weekend" })).toBeVisible();
    await expect(preview.getByRole("heading", { name: /Hadimba Temple/ })).toBeVisible();
    await expect(page.locator(".leaflet-marker-icon.map-pin").first()).toBeVisible();
    await audit(page);
    await shot(page, "ai-plan");

    await preview.getByLabel("Start date").fill("2027-06-01");
    await preview.getByLabel("Travellers").fill("2");
    await preview.getByRole("button", { name: "Save trip" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Manali weekend" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Solang Valley" })).toBeVisible();

    // From the trip, ask for a change: it is previewed first, then applied
    await page.getByRole("link", { name: "Ask WanderAI" }).click();
    await expect(page.getByLabel("Talk about a saved trip").locator("option:checked")).toHaveText("Manali weekend");
    await ask(page, "Change my second day to include more adventure activities");
    const changes = page.getByRole("region", { name: "Proposed changes" });
    await expect(changes.getByText("Removes: Solang Valley")).toBeVisible();
    await expect(changes.getByRole("heading", { name: /Paragliding/ })).toBeVisible();
    await audit(page);
    await shot(page, "ai-changes");
    await changes.getByRole("button", { name: "Apply to my trip" }).click();
    await expect(page.getByRole("heading", { name: "Day 2 · Adventure" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "River rafting" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Hadimba Temple" })).toBeVisible();

    // History: reopen, compare, pack, fall back when the provider is down, delete
    await page.getByRole("link", { name: "WanderAI", exact: true }).click();
    await page.getByRole("button", { name: "Plan a 2-day trip to Manali", exact: true }).click();
    await expect(page.getByRole("log")).toContainText("relaxed two day plan");
    await page.getByRole("button", { name: "New conversation" }).click();
    await ask(page, "Compare Kyoto and Jaipur");
    await expect(page.getByRole("region", { name: "Comparison", exact: true }).first().getByRole("columnheader", { name: "Kyoto" })).toBeVisible();
    await audit(page);
    await ask(page, "What should I pack?");
    await page.getByRole("checkbox", { name: "Fleece" }).check();
    await ask(page, "offline: budget for 3 days in Jaipur");
    await expect(page.getByRole("log")).toContainText("The AI model is unavailable right now.");
    await expect(page.getByRole("region", { name: "Budget estimate" }).getByRole("rowheader", { name: "Total" })).toBeVisible();

    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await audit(page);
    await page.setViewportSize({ width: 320, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await shot(page, "ai-phone-dark");

    await page.getByRole("button", { name: "Delete conversation Compare Kyoto and Jaipur" }).click();
    await expect(page.getByRole("log")).toContainText("Ask me where to go");
    expect(problems, problems.join("\n")).toEqual([]);
});
