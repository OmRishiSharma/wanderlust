// Maps and smart tools: routes, weather, currency, place picking and nearby sights, with the
// outside services stood in for by e2e/fake-travel.js.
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
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
    // Pins of places that are close together overlap. WCAG 2.5.8 exempts map pins, whose
    // position is essential, and each one is also listed as text next to the map.
    const real = violations
        .map((v) => ({ ...v, nodes: v.id === "target-size" ? v.nodes.filter((n) => !n.html.includes("leaflet-marker-icon")) : v.nodes }))
        .filter((v) => v.nodes.length);
    expect(real.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
};
const noSideScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const panel = (page, name) => page.getByRole("region", { name, exact: true });

test("the tools page plans a route, shows weather and converts money", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/app/");
    await page.getByRole("link", { name: "Tools", exact: true }).click();

    const route = panel(page, "Route between destinations");
    await route.getByRole("button", { name: "Find route" }).click();
    await expect(route.getByRole("status")).toContainText(/km, about/);
    await expect(route.getByRole("list", { name: "Legs" })).toContainText("Jaipur → Manali");
    await expect(route.locator("path.map-route")).toHaveCount(1);
    await route.getByRole("button", { name: "Add a stop" }).click();
    await expect(route.locator("path.map-route")).toHaveCount(0); // a changed route is not left on screen

    // no road across an ocean
    await route.getByRole("button", { name: "Remove stop 3" }).click();
    await route.getByLabel("Stop 1").selectOption("new-york");
    await route.getByLabel("Stop 2").selectOption("kyoto");
    await route.getByRole("button", { name: "Find route" }).click();
    await expect(route.getByRole("alert")).toContainText("No route by land");

    const weather = panel(page, "Weather");
    await expect(weather.getByRole("list", { name: "Forecast" }).getByRole("listitem")).toHaveCount(7);
    await expect(weather.getByRole("list", { name: "Weather advice" })).toContainText("Rain is likely");

    const money = panel(page, "Currency converter");
    await money.getByLabel("To").selectOption("JPY");
    await money.getByLabel("Amount").fill("900");
    await expect(money.locator(".converted")).toContainText("1,500");
    await expect(money.getByText("Rates last updated 1 Dec 2026.")).toBeVisible();

    await audit(page);
    await shot(page, "tools");
    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await page.setViewportSize({ width: 320, height: 800 });
    await noSideScroll(page);
    await audit(page);
    await shot(page, "tools-phone-dark");

    // the failed route across the ocean is the one expected error
    expect(problems.filter((p) => !p.includes("422")), problems.join("\n")).toEqual([]);
});

test("destinations on a map, then weather, currency and sights on a guide", async ({ page }) => {
    await page.goto("/app/explore");
    await page.getByRole("button", { name: "Map", exact: true }).click();
    const map = page.getByRole("region", { name: "Map of destinations" });
    await expect(map.locator(".leaflet-marker-icon")).toHaveCount(50);
    await page.getByLabel("Country").selectOption("India");
    await expect(map.locator(".leaflet-marker-icon")).toHaveCount(20);
    await map.getByRole("button", { name: /Jaipur, India/ }).click();
    await expect(map.getByRole("link", { name: "Open guide" })).toBeVisible();
    await audit(page);
    await shot(page, "explore-map");
    await map.getByRole("link", { name: "Open guide" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Jaipur" })).toBeVisible();
    await expect(panel(page, "Weather").getByRole("list", { name: "Forecast" })).toBeVisible();
    await expect(panel(page, "Currency").locator(".converted")).toContainText("$");
    await page.getByRole("button", { name: "Find nearby sights" }).click();
    await expect(page.getByRole("list", { name: "Sights nearby" }).getByRole("listitem")).toHaveCount(2);
    await expect(page.locator(".leaflet-marker-icon.map-dot")).toHaveCount(2);
    await audit(page);
    await shot(page, "guide-tools");
});

test("a trip: find places, see the route, use the quicker order", async ({ page }) => {
    const problems = watch(page);
    const name = `mapper_${Date.now()}`;
    await page.goto("/app/register");
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Email").fill(`${name}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page.getByLabel("Account menu")).toBeVisible();

    // a place outside the guide has nothing to map until an activity is located
    const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    await page.goto("/app/trips/new");
    await page.getByLabel("Trip name").fill("Valley loop");
    await page.getByLabel("Destination").fill("Test Valley");
    await page.getByLabel("Start date").fill(inDays(2));
    await page.getByLabel("End date").fill(inDays(3));
    await page.getByRole("button", { name: "Create trip" }).click();
    await expect(page.getByText("Give an activity a location")).toBeVisible();

    const dialog = page.getByRole("dialog");
    const add = async (title, lat) => {
        await page.getByRole("button", { name: "Add activity to day 1" }).click();
        await dialog.getByLabel("Activity", { exact: true }).fill(title);
        await dialog.getByRole("button", { name: "Find on the map" }).click();
        await dialog.getByLabel("Find a place by name").fill(title);
        await dialog.getByLabel("Find a place by name").press("Enter"); // searches, does not save
        await dialog.getByRole("button", { name: new RegExp(title) }).first().click();
        await expect(dialog.getByLabel("Latitude")).toHaveValue("32.25");
        await dialog.getByLabel("Latitude").fill(String(lat));
        await dialog.getByRole("button", { name: "Add to day" }).click();
        await expect(dialog).toBeHidden();
    };
    await add("South gate", 32.0);
    await add("North ridge", 32.3);
    await add("Middle lake", 32.1);

    // clicking the map sets the location too
    await page.getByRole("button", { name: "Add activity to day 2" }).click();
    await dialog.getByRole("button", { name: "Find on the map" }).click();
    await dialog.getByRole("region", { name: "Choose a location on the map" }).click({ position: { x: 160, y: 90 } });
    await expect(dialog.getByLabel("Latitude")).not.toHaveValue("");
    await audit(page);
    await dialog.getByRole("button", { name: "Close" }).click();

    const map = panel(page, "Map and routes");
    await map.getByRole("button", { name: "Day 1", exact: true }).click();
    await map.getByRole("button", { name: "Show route for day 1" }).click();
    await expect(map.getByRole("list", { name: "Legs" }).getByRole("listitem")).toHaveCount(2);
    await expect(map.locator("path.map-route")).toHaveCount(1);
    await expect(map.getByText("Suggested visit order")).toBeVisible();
    await shot(page, "trip-route");
    await map.getByRole("button", { name: "Use this order" }).click();
    const titles = page.getByRole("region", { name: /^Day 1/ }).getByRole("heading", { level: 3 });
    await expect(titles).toHaveText(["South gate", "Middle lake", "North ridge"]);
    await expect(map.locator("path.map-route")).toHaveCount(0);

    const nearby = panel(page, "Nearby sights");
    await nearby.getByLabel("Add sights to").selectOption("2");
    await nearby.getByRole("button", { name: "Find nearby sights" }).click();
    await nearby.getByRole("button", { name: "Add: Old Fort" }).click();
    await expect(page.getByRole("region", { name: /^Day 2/ }).getByRole("heading", { name: "Old Fort" })).toBeVisible();

    await expect(panel(page, "Weather for your dates").getByRole("list", { name: "Forecast" }).getByRole("listitem")).toHaveCount(2);
    await audit(page);
    await shot(page, "trip-tools");
    await page.setViewportSize({ width: 320, height: 800 });
    await noSideScroll(page);
    await shot(page, "trip-tools-phone");
    expect(problems, problems.join("\n")).toEqual([]);
});
