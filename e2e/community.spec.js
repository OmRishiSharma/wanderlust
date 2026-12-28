// Community, reviews and shared trips, each with real second people in their own browser windows.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { PASSWORD, watch } = require("./helpers");

test.skip(!fs.existsSync(path.join(__dirname, "..", "client", "dist", "index.html")), "run `npm run build:client` first");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpXNwAAAABJRU5ErkJggg==", "base64");
const photo = { name: "view.png", mimeType: "image/png", buffer: PNG };

const shot = async (page, name) => {
    if (process.env.SHOTS_DIR) await page.screenshot({ path: path.join(process.env.SHOTS_DIR, `${name}.png`), fullPage: true });
};
const audit = async (page) => {
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished)));
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
    // map pins may overlap (WCAG's map exception); everything else must pass
    const real = violations.filter((v) => !(v.id === "target-size" && v.nodes.every((n) => String(n.html).includes("leaflet-marker-icon"))));
    expect(real.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
};
const noSideScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const panel = (page, name) => page.getByRole("region", { name, exact: true });

async function register(page, prefix) {
    const name = `${prefix}_${Date.now()}`;
    await page.goto("/app/register");
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Email").fill(`${name}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page.getByLabel("Account menu")).toBeVisible();
    return name;
}
async function person(browser, prefix) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const problems = watch(page);
    return { context, page, problems, name: await register(page, prefix) };
}

test("write with photos, follow, like, comment, report, and an admin removes it", async ({ browser }) => {
    test.setTimeout(150_000);
    const writer = await person(browser, "writer");
    const reader = await person(browser, "reader");
    const title = `Three days in Manali ${Date.now()}`;

    await writer.page.goto("/app/community");
    await writer.page.getByRole("button", { name: "Write a post" }).click();
    const dialog = writer.page.getByRole("dialog");
    await dialog.getByLabel("Kind").selectOption("blog");
    await dialog.getByLabel("Title").fill(title);
    await dialog.getByLabel("Your story").fill("We walked up to the temple early.\nThen trout for lunch.");
    await dialog.getByLabel("Destination (optional)").selectOption("manali");
    await dialog.getByLabel(/Photos/).setInputFiles(photo);
    await dialog.getByRole("button", { name: "Publish" }).click();
    await expect(writer.page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(writer.page.getByRole("img", { name: `${title}, photo 1` })).toBeVisible();
    await audit(writer.page);
    await shot(writer.page, "community-post");
    const postUrl = writer.page.url();

    const p = reader.page;
    await p.goto("/app/community");
    await p.getByRole("link", { name: writer.name }).first().click();
    await p.getByRole("button", { name: "Follow" }).click();
    await expect(p.getByRole("button", { name: "Following" })).toBeVisible();
    await expect(p.getByText("1 follower")).toBeVisible();
    await audit(p);
    await shot(p, "community-profile");
    await p.goto("/app/community?feed=following");
    await p.getByRole("button", { name: `Like ${title}, 0 likes` }).click();
    await expect(p.getByRole("button", { name: `Like ${title}, 1 like` })).toHaveAttribute("aria-pressed", "true");
    await audit(p);
    await shot(p, "community-feed");
    await p.setViewportSize({ width: 320, height: 800 });
    await noSideScroll(p);
    await p.setViewportSize({ width: 1280, height: 800 });

    await p.getByRole("link", { name: title, exact: true }).click();
    await p.getByLabel("Add a comment").fill("Which temple was it?");
    await p.getByRole("button", { name: "Comment", exact: true }).click();
    await expect(p.getByRole("list", { name: "Comments" })).toContainText("Which temple was it?");
    await p.getByRole("button", { name: "Report this post" }).click();
    await p.getByRole("dialog").getByLabel("What is wrong with it?").fill("Testing the report queue");
    await p.getByRole("dialog").getByRole("button", { name: "Send report" }).click();
    await expect(p.getByText("Reported. An administrator will look at it.")).toBeVisible();

    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    await admin.goto("/app/login");
    await admin.getByLabel("Username").fill("admin");
    await admin.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await admin.getByRole("button", { name: "Log in" }).click();
    await expect(admin.getByLabel("Account menu")).toBeVisible();
    await admin.goto("/app/admin");
    await admin.getByRole("button", { name: /reports/i }).click();
    const item = admin.getByRole("listitem").filter({ hasText: title });
    await expect(item).toContainText("Testing the report queue");
    await audit(admin);
    await item.getByRole("button", { name: /^Remove the post/ }).click();
    await expect(item).toHaveCount(0);
    // speed measurements from the visits so far are listed for admins
    await admin.getByRole("button", { name: /performance/i }).click();
    await expect(admin.getByRole("group", { name: "Web vitals" })).toBeVisible();
    await audit(admin);
    expect([...writer.problems, ...reader.problems]).toEqual([]);
    await p.goto(postUrl); // gone: the API answers 404 from here on
    await expect(p.getByRole("link", { name: "Back to the community" })).toBeVisible();

    for (const c of [writer.context, reader.context, adminContext]) await c.close();
});

test("review a destination with a photo, edit it, and rate a sight", async ({ page }) => {
    const problems = watch(page);
    const name = await register(page, "critic");
    await page.goto("/app/destinations/goa");
    const form = page.getByRole("form", { name: "Write a review" });
    await form.getByLabel("Your rating").selectOption("4");
    await form.getByLabel("Your experience").fill("Quiet beaches in the south.");
    await form.getByLabel(/Photos/).setInputFiles(photo);
    await form.getByRole("button", { name: "Post review" }).click();
    await expect(page.getByRole("img", { name: `Photo from ${name}, photo 1` })).toBeVisible();

    await page.getByRole("button", { name: "Edit your review" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Your experience").fill("Quiet beaches, and very good fish.");
    await dialog.getByRole("checkbox", { name: "Remove photo 1" }).check();
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Quiet beaches, and very good fish.")).toBeVisible();
    await expect(page.getByRole("img", { name: `Photo from ${name}, photo 1` })).toHaveCount(0);

    const rate = page.getByLabel(/^Your rating for /).first();
    await rate.selectOption("5");
    await expect(rate).toHaveValue("5");
    await page.reload();
    await expect(page.getByLabel(/^Your rating for /).first()).toHaveValue("5");
    await audit(page);
    await shot(page, "destination-reviews");
    await page.getByRole("button", { name: `Delete review by ${name}` }).click();
    expect(problems).toEqual([]);
});

test("plan a trip together: invite, roles, suggestions, votes and live changes", async ({ browser }) => {
    test.setTimeout(150_000);
    const owner = await person(browser, "host");
    const friend = await person(browser, "friend");
    const a = owner.page;
    const b = friend.page;

    await a.goto("/app/trips/new?destination=manali");
    await a.getByLabel("Trip name").fill("Shared hills");
    await a.getByLabel("Start date").fill("2027-05-10");
    await a.getByLabel("End date").fill("2027-05-11");
    await a.getByRole("button", { name: "Create trip" }).click();
    const people = panel(a, "Travelling together");
    await expect(people).toBeVisible();
    const tripUrl = a.url();
    await people.getByLabel("Invite by username").fill(friend.name);
    await people.getByLabel("They can").selectOption("viewer");
    await people.getByRole("button", { name: "Invite" }).click();
    await expect(people.getByText("invited, not yet joined")).toBeVisible();

    await b.goto("/app/trips");
    await b.getByRole("button", { name: "Join Shared hills" }).click();
    await expect(b.getByText("You can view this trip, suggest places and vote.")).toBeVisible();
    await expect(b.getByRole("button", { name: "Edit trip" })).toHaveCount(0);
    await expect(b.getByRole("button", { name: /Add activity/ })).toHaveCount(0);
    // the owner's screen hears about it without reloading
    await expect(people.getByRole("list", { name: "People on this trip" })).toContainText(friend.name);
    await expect(people.getByText("invited, not yet joined")).toHaveCount(0);

    const ideas = panel(b, "Suggested places");
    await ideas.getByLabel("Place to suggest").fill("Old Manali cafes");
    await ideas.getByRole("button", { name: "Suggest" }).click();
    const seen = panel(a, "Suggested places");
    await expect(seen).toContainText("Old Manali cafes");
    await seen.getByRole("button", { name: /^Vote for Old Manali cafes, 0 votes/ }).click();
    await expect(ideas.getByRole("button", { name: /^Vote for Old Manali cafes, 1 vote$/ })).toBeVisible();

    await people.getByLabel(`Role of ${friend.name}`).selectOption("editor");
    await expect(b.getByRole("button", { name: "Edit trip" })).toHaveCount(0);
    const addButton = b.getByRole("button", { name: /Add activity/ }).first();
    await expect(addButton).toBeVisible();
    await addButton.click();
    const dialog = b.getByRole("dialog");
    await dialog.getByLabel("Activity", { exact: true }).fill("River walk");
    await dialog.getByRole("button", { name: "Add to day" }).click();
    await expect(dialog).toBeHidden();
    await expect(a.getByText("River walk")).toBeVisible();
    await a.getByRole("button", { name: /^Vote for River walk/ }).click();
    await expect(b.getByRole("button", { name: /^Vote for River walk, 1 vote$/ })).toBeVisible();
    await audit(a);
    await audit(b);
    await shot(a, "shared-trip-owner");
    await shot(b, "shared-trip-friend");
    await b.setViewportSize({ width: 320, height: 800 });
    await noSideScroll(b);
    await b.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await audit(b);
    await shot(b, "shared-trip-phone-dark");

    // expenses are shared and live too
    await a.goto(`${tripUrl}/budget`);
    await b.goto(`${tripUrl}/budget`);
    await expect(panel(a, "Split with others")).toContainText(friend.name);
    await b.getByRole("button", { name: "Add expense" }).click();
    await dialog.getByLabel("What was it?").fill("Bus tickets");
    await dialog.getByLabel("Amount").fill("900");
    await dialog.getByRole("button", { name: "Add expense" }).click();
    await expect(a.getByText("Bus tickets").first()).toBeVisible();

    await a.goto(tripUrl);
    await panel(a, "Travelling together").getByRole("button", { name: `Remove ${friend.name}` }).click();
    await a.getByRole("button", { name: "Yes, remove" }).click();
    await expect(b.getByText("Bus tickets").first()).toBeVisible(); // already loaded
    await b.goto(tripUrl);
    await expect(b.getByRole("heading", { name: "Shared hills" })).toHaveCount(0);

    expect(owner.problems).toEqual([]);
    for (const c of [owner.context, friend.context]) await c.close();
});
