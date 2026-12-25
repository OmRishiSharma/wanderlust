import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { AuthProvider } from "../src/features/auth/AuthProvider.jsx";
import ExplorePage from "../src/pages/ExplorePage.jsx";

const kyoto = { slug: "kyoto", name: "Kyoto", country: "Japan", image: "", avgDailyCost: 11000, currency: "INR", rating: null, tags: ["culture"] };

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

test("asks the API for the chosen category and explains an empty result", async () => {
    const asked = [];
    vi.stubGlobal("fetch", async (url) => {
        if (url.endsWith("/auth/me")) return { ok: true, status: 200, json: async () => ({ user: null }) };
        asked.push(url);
        const empty = url.includes("tag=culture");
        return { ok: true, status: 200, json: async () => ({ destinations: empty ? [] : [kyoto], total: empty ? 0 : 1, page: 1, pages: 1, countries: ["Japan"], tags: ["culture"] }) };
    });
    render(
        <MemoryRouter initialEntries={["/explore"]}>
            <AuthProvider>
                <ExplorePage />
            </AuthProvider>
        </MemoryRouter>
    );

    expect(await screen.findByRole("link", { name: "Kyoto" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "culture" }));
    expect(await screen.findByText("Nothing matches yet")).toBeTruthy();
    expect(asked.at(-1)).toBe("/api/v1/destinations?tag=culture");
});
