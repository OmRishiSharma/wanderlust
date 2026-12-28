// Budget and expenses: plan, record, attach a receipt, split, report, on desktop and phone.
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
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
};
const noSideScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const panel = (page, name) => page.getByRole("region", { name, exact: true });

test("budget a trip, record and split expenses, keep a receipt, export", async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    const name = `spender_${Date.now()}`;
    await page.goto("/app/register");
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Email").fill(`${name}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page.getByLabel("Account menu")).toBeVisible();

    await page.goto("/app/trips/new?destination=manali");
    await page.getByLabel("Trip name").fill("Money trip");
    await page.getByLabel("Start date").fill("2027-05-10");
    await page.getByLabel("End date").fill("2027-05-12");
    await page.getByLabel("Travellers").fill("2");
    await page.getByLabel("Budget for the group").fill("20000");
    await page.getByRole("button", { name: "Create trip" }).click();
    await page.getByRole("link", { name: "Budget & expenses" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Budget and expenses" })).toBeVisible();
    await expect(page.getByText("Nothing recorded yet.")).toBeVisible();

    // a suggestion fills the form and saves nothing until asked
    const plan = panel(page, "Budget plan");
    await plan.getByRole("button", { name: "Suggest a budget" }).click();
    await expect(plan.getByText("WanderAI suggests")).toBeVisible();
    await plan.getByRole("button", { name: "Use these amounts" }).click();
    await expect(plan.getByLabel("Food", { exact: true })).toHaveValue("4000");
    await expect(panel(page, "By category").getByRole("row", { name: /Food/ })).toContainText("Not set");
    await plan.getByRole("button", { name: "Save budget" }).click();
    await expect(panel(page, "By category").getByRole("row", { name: /Food/ })).toContainText("₹4,000");

    const split = panel(page, "Split with others");
    for (const person of ["Asha", "Ben"]) {
        await split.getByLabel("Name").fill(person);
        await split.getByRole("button", { name: "Add person" }).click();
        await expect(split.getByRole("button", { name: `Remove ${person}` })).toBeVisible();
    }

    const dialog = page.getByRole("dialog");
    async function add({ title, amount, category, when, payer, receipt }) {
        await page.getByRole("button", { name: "Add expense" }).click();
        await dialog.getByLabel("What was it?").fill(title);
        await dialog.getByLabel("Amount").fill(String(amount));
        await dialog.getByLabel("Category").selectOption(category);
        await dialog.getByLabel("Payment date").fill(when);
        if (payer) await dialog.getByLabel("Paid by").selectOption({ label: payer });
        if (receipt) await dialog.getByLabel(/Receipt/).setInputFiles(receipt);
        await dialog.getByRole("button", { name: "Add expense" }).click();
        await expect(dialog).toBeHidden();
    }
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpXNwAAAABJRU5ErkJggg==", "base64");
    await add({ title: "Hotel deposit", amount: 9500, category: "stay", when: "2027-04-02", payer: "Asha", receipt: { name: "bill.png", mimeType: "image/png", buffer: png } });
    await add({ title: "Trout lunch", amount: 4500, category: "food", when: "2027-05-10", payer: "Ben" });

    const overview = panel(page, "Overview");
    await expect(overview.getByText("₹14,000")).toBeVisible();
    await expect(overview.getByText("₹6,000")).toBeVisible();
    await expect(overview.getByText("70% of the budget used.")).toBeVisible();
    const warnings = page.getByRole("list", { name: "Spending warnings" });
    await expect(warnings).toContainText("Food is over its budget");
    await expect(warnings).toContainText("Accommodation is over its budget");
    await expect(split.getByRole("list", { name: "Payments to settle up" })).toContainText("Ben pays Asha ₹2,500.00");

    const link = page.getByRole("link", { name: "View receipt for Hotel deposit" });
    const receipt = await page.request.get(await link.getAttribute("href"));
    expect([receipt.status(), receipt.headers()["content-type"]]).toEqual([200, "image/png"]);

    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download CSV" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("money-trip-expenses.csv");
    expect(fs.readFileSync(await file.path(), "utf8")).toContain("Trout lunch,food,4500,INR,4500,cash,Ben,Everyone");

    await page.getByRole("button", { name: "Edit Trout lunch" }).click();
    await dialog.getByLabel("Amount").fill("3000");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(overview.getByText("₹12,500")).toBeVisible();
    await expect(warnings).not.toContainText("Food is over");
    await audit(page);
    await shot(page, "budget");

    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("button", { name: "Add expense" })).toBeHidden();
    await expect(page.getByRole("heading", { name: "Trout lunch" })).toBeVisible();
    await shot(page, "budget-print");
    await page.emulateMedia({ media: "screen" });

    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await audit(page);
    await page.setViewportSize({ width: 320, height: 800 });
    await noSideScroll(page);
    await audit(page);
    await shot(page, "budget-phone-dark");
    await page.getByRole("button", { name: "Add expense" }).click();
    await noSideScroll(page);
    await audit(page);
    await shot(page, "budget-phone-form");
    await dialog.getByRole("button", { name: "Close" }).click();

    await page.getByRole("button", { name: "Delete Trout lunch" }).click();
    await dialog.getByRole("button", { name: "Yes, delete" }).click();
    await expect(overview.getByText("₹9,500").first()).toBeVisible();

    expect(problems, problems.join("\n")).toEqual([]);
});
