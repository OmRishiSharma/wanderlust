// The only place that calls fetch(). Adds the CSRF token, parses JSON and turns every
// failure into an ApiError carrying the server's { code, message, details }.
const BASE = "/api/v1";
let csrfToken = null;

export class ApiError extends Error {
    constructor(status, { code = "network_error", message = "Something went wrong. Please try again.", details } = {}) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

async function send(method, path, body, token) {
    const isForm = body instanceof FormData; // file uploads: the browser sets the content type
    let res;
    try {
        res = await fetch(BASE + path, {
            method,
            credentials: "same-origin",
            headers: {
                accept: "application/json",
                ...(body !== undefined && !isForm && { "content-type": "application/json" }),
                ...(token && { "x-csrf-token": token }),
            },
            body: body === undefined || isForm ? body : JSON.stringify(body),
        });
    } catch {
        throw new ApiError(0, { message: "Can't reach the server. Check your connection." });
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, data?.error);
    if (data?.csrfToken) csrfToken = data.csrfToken; // login/logout issue a new one
    return data;
}

async function request(method, path, body) {
    if (method === "GET") return send(method, path);
    if (!csrfToken) await send("GET", "/csrf");
    try {
        return await send(method, path, body, csrfToken);
    } catch (err) {
        if (err.status !== 403) throw err;
        await send("GET", "/csrf"); // the session expired: get a fresh token and retry once
        return send(method, path, body, csrfToken);
    }
}

export const api = {
    get: (path) => request("GET", path),
    post: (path, body = {}) => request("POST", path, body),
    put: (path, body = {}) => request("PUT", path, body),
    patch: (path, body = {}) => request("PATCH", path, body),
    delete: (path) => request("DELETE", path),
};

export const resetApiClient = () => {
    csrfToken = null;
};
