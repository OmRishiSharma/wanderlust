// Profile, settings and admin screens in the browser. Needs `npm run build:client` first.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { PASSWORD, watch, openAccount } = require("./helpers");

test.skip(!fs.existsSync(path.join(__dirname, "..", "client", "dist", "index.html")), "run `npm run build:client` first");

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SHOTS = process.env.SHOTS_DIR;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpH1wAAAABJRU5ErkJggg==", "base64");

async function signIn(page, username, password = PASSWORD) {
    await page.goto("/app/login");
    await page.getByLabel("Username or email").fill(username);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("heading", { name: /^Welcome/ })).toBeVisible();
}

async function check(page, name, heading) {
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.locator(".skeleton")).toHaveCount(0);
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished)));
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const summary = violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`);
    expect(summary, `${name}: ${summary.join("\n")}`).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}

for (const [theme, width, height] of [["light", 1440, 900], ["dark", 320, 700]]) {
    test(`account screens: ${theme}, ${width}px`, async ({ page }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height });
        await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
        const problems = watch(page);
        const visit = async (name, url, heading) => {
            await page.goto(url);
            await check(page, name, heading);
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}-${theme}.png`), fullPage: true });
        };
        await visit("login", "/app/login", "Log in");
        await visit("forgot", "/app/forgot", "Reset your password");
        await signIn(page, "admin");
        await visit("profile", "/app/profile", "Profile");
        await visit("settings", "/app/settings", "Settings");
        await visit("admin", "/app/admin", "Manage Wanderlust");
        expect(problems, problems.join("\n")).toEqual([]);
    });
}

test("edit profile and photo, then change the password", async ({ page }) => {
    const problems = watch(page);
    const name = `acct_${Date.now()}`;
    await page.goto("/app/register");
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Email").fill(`${name}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page.getByText("Your email address is not verified yet.")).toBeVisible();

    await page.goto("/app/profile");
    await page.getByLabel("Name", { exact: true }).fill("Ada Traveller");
    await page.getByLabel("Travel style").selectOption("solo");
    await page.getByRole("button", { name: "Beach" }).click();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Profile saved")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Ada Traveller");
    await expect(page.getByRole("button", { name: "Beach" })).toHaveAttribute("aria-pressed", "true");

    await page.locator("#avatar").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByAltText("Your profile photo")).toBeVisible();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByAltText("Your profile photo")).toBeHidden();

    await page.goto("/app/dashboard");
    await expect(page.getByRole("heading", { name: "Picked for you" })).toBeVisible();

    await page.goto("/app/settings");
    await page.getByLabel("Current password", { exact: true }).fill(PASSWORD);
    await page.getByLabel("New password", { exact: true }).fill("Changed#Pass99");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Password changed.", { exact: false })).toBeVisible();
    await openAccount(page);
    await page.getByRole("button", { name: "Log out" }).click();
    await signIn(page, name, "Changed#Pass99");
    expect(problems, problems.join("\n")).toEqual([]);
});

test("admin page is closed to users; an admin can add and remove a destination", async ({ page }) => {
    await signIn(page, "demo_guest");
    await page.goto("/app/admin");
    await expect(page.getByText("This area is for administrators.")).toBeVisible();
    await openAccount(page);
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page.getByRole("link", { name: "Log in" })).toBeVisible(); // signed out before moving on
    await expect(page).toHaveURL(/\/app\/?$/); // the home page, not a login that leads back to admin

    await signIn(page, "admin");
    const problems = watch(page);
    await openAccount(page);
    await page.getByRole("link", { name: "Admin" }).click();
    await page.getByRole("button", { name: "Destinations" }).click();
    await page.getByRole("button", { name: "Add destination" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Name", { exact: true }).fill("Hampi Test");
    await form.getByLabel("Country", { exact: true }).fill("India");
    await form.getByLabel("Daily cost (INR)").fill("3000");
    await form.getByLabel("Latitude", { exact: true }).fill("15.3");
    await form.getByLabel("Longitude", { exact: true }).fill("76.4");
    await form.getByLabel("Image link", { exact: false }).fill("https://images.unsplash.com/photo-1477587458883-47145ed94245?w=800");
    await form.getByLabel("Description", { exact: true }).fill("Ruins and boulders along the river.");
    await form.getByLabel("Attractions", { exact: false }).fill("Virupaksha Temple | Still in use | 15.335 | 76.459");
    await form.getByRole("button", { name: "Save destination" }).click();
    await expect(form).toBeHidden();
    await page.getByRole("button", { name: "Delete Hampi Test" }).click();
    await page.getByRole("button", { name: "Yes, delete" }).click();
    await expect(page.getByText("Hampi Test")).toBeHidden();
    expect(problems, problems.join("\n")).toEqual([]);
});
