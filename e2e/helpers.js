const PASSWORD = "Wanderlust#123";

async function login(page, username = "demo_guest", next = "/listings") {
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await page.fill("#username", username);
    await page.fill("#password", PASSWORD);
    await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login")), page.click('form.auth-card button[type="submit"]')]);
}

// Opens the account dropdown in the header (the same on every page).
const openAccount = (page) => page.getByLabel("Account menu").click();

// First listing link on /listings, optionally preferring one that matches a filter.
async function firstListingPath(page, query = "") {
    await page.goto(`/listings${query}`);
    return page.locator(".card-body").first().getAttribute("href");
}

// Collects console errors, uncaught exceptions and failed same-origin requests.
function watch(page) {
    const problems = [];
    page.on("console", (m) => {
        if (m.type() === "error") problems.push(`console: ${m.text()}`);
    });
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("response", (r) => {
        const u = new URL(r.url());
        if (u.hostname === "localhost" && r.status() >= 400 && !r.url().includes("/api/")) problems.push(`HTTP ${r.status()} ${u.pathname}`);
    });
    return problems;
}

module.exports = { PASSWORD, login, openAccount, firstListingPath, watch };
