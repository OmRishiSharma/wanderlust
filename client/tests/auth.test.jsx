import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { AuthProvider } from "../src/features/auth/AuthProvider.jsx";
import AppRoutes from "../src/routes/AppRoutes.jsx";
import { resetApiClient } from "../src/services/apiClient.js";

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
const fakeServer = (routes) => vi.stubGlobal("fetch", async (url, options) => routes[`${options.method} ${url}`]);
const open = (path) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <AuthProvider>
                <AppRoutes />
            </AuthProvider>
        </MemoryRouter>
    );

afterEach(() => {
    cleanup();
    resetApiClient();
    vi.unstubAllGlobals();
});

test("a signed-out visitor is sent to log in, then back to the page they wanted", async () => {
    fakeServer({
        "GET /api/v1/auth/me": reply(200, { user: null }),
        "GET /api/v1/csrf": reply(200, { csrfToken: "t" }),
        "POST /api/v1/auth/login": reply(200, { user: { username: "maya" }, csrfToken: "t2" }),
    });
    open("/dashboard");

    fireEvent.change(await screen.findByLabelText("Username or email"), { target: { value: "maya" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret-password" } });
    fireEvent.submit(screen.getByRole("button", { name: "Log in" }).closest("form"));

    expect(await screen.findByRole("heading", { name: "Welcome, maya" })).toBeTruthy();
});

test("shows the server's field messages", async () => {
    fakeServer({
        "GET /api/v1/auth/me": reply(200, { user: null }),
        "GET /api/v1/csrf": reply(200, { csrfToken: "t" }),
        "POST /api/v1/auth/register": reply(400, {
            error: { code: "bad_request", message: "Check the form.", details: [{ field: "email", message: "email is invalid" }] },
        }),
    });
    open("/register");
    fireEvent.submit((await screen.findByRole("button", { name: "Sign up" })).closest("form"));
    expect(await screen.findByText("email is invalid")).toBeTruthy();
});
