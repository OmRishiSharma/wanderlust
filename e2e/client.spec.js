// The built React app, served by Express under the real Content-Security-Policy.
// Needs `npm run build:client` first.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const { watch, openAccount } = require("./helpers");

test.skip(!fs.existsSync(path.join(__dirname, "..", "client", "dist", "index.html")), "run `npm run build:client` first");

test("React app: protected route, sign up, deep link, log out, log in", async ({ page }) => {
    const problems = watch(page);
    const name = `react_${Date.now()}`;

    await page.goto("/app/dashboard");
    await expect(page).toHaveURL(/\/app\/login$/);

    await page.getByRole("link", { name: "Sign up" }).click();
    // the login form stays up for a moment after the click, and it has a "Username or email" box
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Email").fill(`${name}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill("Sup3rSecret#pw");
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page.getByRole("heading", { name: `Welcome, ${name}` })).toBeVisible();

    await page.goto("/app/dashboard"); // a full reload keeps the session
    await expect(page.getByRole("heading", { name: `Welcome, ${name}` })).toBeVisible();

    await openAccount(page);
    await page.getByRole("button", { name: "Log out" }).click();
    await page.getByRole("link", { name: "Log in" }).click();
    await page.getByLabel("Username or email").fill(name);
    await page.getByLabel("Password", { exact: true }).fill("Sup3rSecret#pw");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("heading", { name: `Welcome, ${name}` })).toBeVisible();

    expect(problems, problems.join("\n")).toEqual([]);
});
