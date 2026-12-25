// Renders a component with the router, toasts and a sign-in, against a scripted server.
import { cleanup, render } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { MemoryRouter } from "react-router";
import { afterEach, vi } from "vitest";
import ToastProvider from "../../src/components/ui/ToastProvider.jsx";
import { AuthContext } from "../../src/features/auth/authContext.js";
import { resetApiClient } from "../../src/services/apiClient.js";

afterEach(() => {
    cleanup();
    resetApiClient();
    vi.unstubAllGlobals();
});

// `routes` maps "METHOD /path" to a body, [status, body] or a function returning either.
// The returned list records every write that was sent.
export function server(routes = {}) {
    const sent = [];
    vi.stubGlobal("fetch", async (url, options) => {
        const path = url.replace("/api/v1", "");
        const key = `${options.method} ${path}`;
        if (path === "/csrf") return { ok: true, status: 200, json: async () => ({ csrfToken: "t" }) };
        if (options.method !== "GET") sent.push({ key, body: typeof options.body === "string" ? JSON.parse(options.body) : options.body });
        let answer = routes[key];
        if (typeof answer === "function") answer = answer(sent.length);
        if (answer === undefined) answer = [404, { error: { message: `no answer for ${key}` } }];
        const [status, body] = Array.isArray(answer) ? answer : [200, answer];
        return { ok: status < 400, status, json: async () => body };
    });
    return sent;
}

export const show = (element, { user = { username: "maya" }, path = "/" } = {}) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <AuthContext value={{ user, loading: false }}>
                <LazyMotion features={domAnimation}>
                    <ToastProvider>{element}</ToastProvider>
                </LazyMotion>
            </AuthContext>
        </MemoryRouter>
    );

// jsdom has no <dialog> behaviour.
HTMLDialogElement.prototype.showModal ||= function () {
    this.open = true;
};
HTMLDialogElement.prototype.close ||= function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
};
