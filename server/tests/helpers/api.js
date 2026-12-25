// A signed-in JSON and multipart client on top of the harness.
const json = (res) => JSON.parse(res.text);

module.exports = (h) => async (username, extra) => {
    const c = h.client();
    c.csrf = json(await c.get("/api/v1/csrf")).csrfToken;
    if (username) {
        c.user = await h.user({ username, ...extra });
        c.csrf = json(await c.postJson("/api/v1/auth/login", { username, password: h.PASSWORD })).csrfToken;
    }
    c.call = async (method, path, data) => {
        const res = await c.request(`/api/v1${path}`, {
            method,
            headers: { "content-type": "application/json", accept: "application/json", "x-csrf-token": c.csrf },
            body: data ? JSON.stringify(data) : undefined,
        });
        return { status: res.status, body: json(res) };
    };
    c.form = async (method, path, fields, files = []) => {
        const form = new FormData();
        for (const [k, v] of Object.entries(fields)) form.append(k, v);
        for (const [i, bytes] of files.entries()) form.append("images", new Blob([bytes], { type: "image/png" }), `p${i}.png`);
        const res = await fetch(`${h.base}/api/v1${path}`, { method, headers: { cookie: c.cookie(), "x-csrf-token": c.csrf }, body: form });
        return { status: res.status, body: await res.json() };
    };
    return c;
};
