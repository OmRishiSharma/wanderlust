// Trip and itinerary management, with no AI involved: plan, reorder, cost, share, print.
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
    // cards fade in: measure contrast once they have arrived
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished)));
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
};
const day = (page, n) => page.getByRole("region", { name: new RegExp(`^Day ${n}`) });
const titles = (page, n) => day(page, n).getByRole("heading", { level: 3 });
const dialog = (page) => page.getByRole("dialog");

async function add(page, n, { title, time, minutes, cost }) {
    await page.getByRole("button", { name: `Add activity to day ${n}` }).click();
    await dialog(page).getByLabel("Activity", { exact: true }).fill(title);
    if (time) await dialog(page).getByLabel("Start time").fill(time);
    if (minutes) await dialog(page).getByLabel("Duration (minutes)").fill(String(minutes));
    if (cost) await dialog(page).getByLabel("Cost for the group").fill(String(cost));
    await dialog(page).getByRole("button", { name: "Add to day" }).click();
    await expect(dialog(page)).toBeHidden();
}

test("plan a four day trip, rearrange it, share it and print it", async ({ page, browser }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    const name = `planner_${Date.now()}`;

    // Signed out, "Create a trip" sends you to log in and then back to the same form.
    await page.goto("/app/destinations/manali");
    await page.getByRole("link", { name: "Create a trip" }).click();
    await page.getByRole("link", { name: "Sign up" }).click();
    // the login form stays up for a moment after the click, and it has a "Username or email" box
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Email").fill(`${name}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page.getByLabel("Trip name")).toBeVisible(); // back where we were headed

    await page.goto("/app/trips");
    await expect(page.getByRole("heading", { name: "No trips yet" })).toBeVisible();
    await page.goto("/app/trips/new?destination=manali");
    await expect(page.getByLabel("Destination")).toHaveValue("Manali");
    await page.getByLabel("Trip name").fill("Manali Adventure Trip");
    await page.getByLabel("Start date").fill("2027-05-10");
    await page.getByLabel("End date").fill("2027-05-13");
    await page.getByLabel("Travellers").fill("2");
    await page.getByLabel("Budget for the group").fill("20000");
    await page.getByRole("button", { name: "mountain", exact: false }).click();
    await page.getByLabel("Description").fill("Four days in the hills.");
    await audit(page);
    await page.getByRole("button", { name: "Create trip" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Manali Adventure Trip" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /^Day \d/ })).toHaveCount(4);

    await day(page, 1).getByRole("button", { name: "Name day 1" }).click();
    await dialog(page).getByLabel("Day title").fill("Explore Manali");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Day 1 · Explore Manali" })).toBeVisible();

    // A sight from the destination guide brings its coordinates, so it appears on the map.
    await page.getByRole("button", { name: "Add activity to day 1" }).click();
    const sights = dialog(page).getByLabel("Start from a sight in Manali");
    const sight = await sights.locator("option").nth(1).textContent();
    await sights.selectOption(sight);
    await expect(dialog(page).getByLabel("Latitude")).not.toHaveValue("");
    await dialog(page).getByLabel("Start time").fill("09:00");
    await dialog(page).getByLabel("Duration (minutes)").fill("120");
    await dialog(page).getByLabel("Cost for the group").fill("500");
    await dialog(page).getByLabel("Notes (not shown on the public link)").fill("Carry cash for the entry");
    await dialog(page).getByRole("button", { name: "Add to day" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page.locator(".leaflet-marker-icon.map-pin")).toHaveCount(1);

    await add(page, 1, { title: "Old Manali", time: "10:00", minutes: 90, cost: 800 });
    await add(page, 1, { title: "Mall Road", time: "17:00", cost: 1200 });
    await expect(day(page, 1).getByText("Overlaps with Old Manali")).toBeVisible();
    await expect(titles(page, 1)).toHaveText([sight, "Old Manali", "Mall Road"]);
    const costs = page.getByRole("region", { name: "Costs" });
    await expect(costs.getByText("₹2,500")).toBeVisible();
    await expect(costs.getByText("₹17,500")).toBeVisible();

    // Edit
    await page.getByRole("button", { name: "Edit Old Manali" }).click();
    await dialog(page).getByLabel("Start time").fill("12:00");
    await dialog(page).getByLabel("Cost for the group").fill("1000");
    await dialog(page).getByRole("button", { name: "Save changes" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(day(page, 1).getByText(/Overlaps/)).toHaveCount(0);
    await expect(costs.getByText("₹2,700")).toBeVisible();

    // Reorder with buttons, then by dragging within and between days
    await page.getByRole("button", { name: "Move Mall Road up" }).click();
    await expect(titles(page, 1)).toHaveText([sight, "Mall Road", "Old Manali"]);
    const row = (title) => page.locator(".timeline-day li", { hasText: title });
    await row("Old Manali").dragTo(row(sight).first());
    await expect(titles(page, 1)).toHaveText(["Old Manali", sight, "Mall Road"]);
    await page.setViewportSize({ width: 1280, height: 1600 }); // both days on screen for the drag
    await row("Mall Road").dragTo(day(page, 2).getByText("Nothing planned yet."));
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(titles(page, 2)).toHaveText(["Mall Road"]);
    await page.reload();
    await expect(titles(page, 1)).toHaveText(["Old Manali", sight]);
    await expect(titles(page, 2)).toHaveText(["Mall Road"]);

    // Move to another day without dragging, then delete
    await page.getByRole("button", { name: "Edit Mall Road" }).click();
    await dialog(page).getByLabel("Day", { exact: true }).selectOption({ index: 3 });
    await dialog(page).getByRole("button", { name: "Save changes" }).click();
    await expect(titles(page, 4)).toHaveText(["Mall Road"]);

    // Shortening past planned days asks first
    await page.getByRole("button", { name: "Edit trip" }).click();
    await dialog(page).getByLabel("End date").fill("2027-05-12");
    await dialog(page).getByRole("button", { name: "Save trip" }).click();
    await expect(dialog(page).getByRole("alert")).toBeVisible();
    await expect(dialog(page).getByRole("button", { name: "Shorten and delete those activities" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Close" }).click();

    await page.getByRole("button", { name: "Delete Mall Road" }).click();
    await dialog(page).getByRole("button", { name: "Yes, delete" }).click();
    await expect(titles(page, 4)).toHaveCount(0);
    await audit(page);
    await shot(page, "trip");

    // Share: the link works signed out and leaves out private details
    await page.getByRole("button", { name: "Share" }).click();
    const link = await dialog(page).getByLabel("Link").inputValue();
    const guest = await browser.newContext();
    const visitor = await guest.newPage();
    await visitor.goto(link);
    await expect(visitor.getByRole("heading", { level: 1, name: "Manali Adventure Trip" })).toBeVisible();
    await expect(visitor.getByRole("heading", { name: "Old Manali" })).toBeVisible();
    await expect(visitor.getByText("Carry cash")).toHaveCount(0);
    await expect(visitor.getByText("₹")).toHaveCount(0);
    await expect(visitor.getByRole("button", { name: /Edit|Delete/ })).toHaveCount(0);
    await audit(visitor);
    await shot(visitor, "trip-shared");
    await dialog(page).getByRole("button", { name: "Stop sharing" }).click();
    await visitor.reload();
    await expect(visitor.getByRole("heading", { name: "We could not load this" })).toBeVisible();
    await guest.close();

    // Export PDF uses the print layout: no navigation or edit controls
    await page.evaluate(() => (window.print = () => (window.printed = document.title)));
    await page.getByRole("button", { name: "Export PDF" }).click();
    expect(await page.evaluate(() => window.printed)).toContain("Manali Adventure Trip");
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("button", { name: "Duplicate" })).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
    await shot(page, "trip-print");
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    if (process.env.SHOTS_DIR) fs.writeFileSync(path.join(process.env.SHOTS_DIR, "trip.pdf"), pdf);
    await page.emulateMedia({ media: "screen" });

    // Dark theme and a 320px phone
    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await audit(page);
    await page.setViewportSize({ width: 320, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await shot(page, "trip-phone-dark");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => delete document.documentElement.dataset.theme);

    // Duplicate, list, dashboard, delete
    await page.getByRole("button", { name: "Duplicate" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Copy of Manali Adventure Trip" })).toBeVisible();
    await page.goto("/app/trips");
    await expect(page.locator("ul.grid > li")).toHaveCount(2);
    await audit(page);
    await shot(page, "trips");
    await page.goto("/app/dashboard");
    await expect(page.getByRole("region", { name: "Your trips" }).getByRole("link", { name: "Manali Adventure Trip", exact: true })).toBeVisible();
    await shot(page, "dashboard-trips");
    await page.getByRole("link", { name: "Copy of Manali Adventure Trip" }).click();
    await page.getByRole("button", { name: "Delete trip" }).click();
    await dialog(page).getByRole("button", { name: "Yes, delete trip" }).click();
    await expect(page.locator("ul.grid > li")).toHaveCount(1);

    // The only error expected is the one the test provokes: the shorten warning (409).
    expect(problems.filter((p) => !p.includes("409")), problems.join("\n")).toEqual([]);
});
