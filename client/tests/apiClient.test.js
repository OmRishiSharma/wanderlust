import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, ApiError, resetApiClient } from "../src/services/apiClient.js";

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
let calls;
const serve = (...replies) =>
    vi.stubGlobal("fetch", async (url, options) => {
        calls.push({ url, method: options.method, token: options.headers["x-csrf-token"] });
        return replies.shift();
    });

beforeEach(() => {
    calls = [];
    resetApiClient();
});
afterEach(() => vi.unstubAllGlobals());

test("fetches a CSRF token before the first write and sends it", async () => {
    serve(reply(200, { csrfToken: "t1" }), reply(200, { ok: true }));
    await api.post("/things", { a: 1 });
    expect(calls.map((c) => [c.method, c.url, c.token])).toEqual([
        ["GET", "/api/v1/csrf", undefined],
        ["POST", "/api/v1/things", "t1"],
    ]);
});

test("retries once with a fresh token after a 403", async () => {
    serve(reply(200, { csrfToken: "old" }), reply(403, { error: { code: "forbidden" } }), reply(200, { csrfToken: "new" }), reply(200, {}));
    await api.post("/things");
    expect(calls.at(-1).token).toBe("new");
});

test("turns the server's error shape into an ApiError", async () => {
    serve(reply(400, { error: { code: "bad_request", message: "Nope", details: [{ field: "email" }] } }));
    const err = await api.get("/things").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, code: "bad_request", message: "Nope", details: [{ field: "email" }] });
});
