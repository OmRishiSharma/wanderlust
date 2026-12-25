// Stands in for the routing, weather, Wikipedia, place-search and exchange-rate services.
const http = require("node:http");

const toRad = (d) => (d * Math.PI) / 180;
const metres = ([x1, y1], [x2, y2]) => Math.round(6371000 * Math.hypot(toRad(x2 - x1) * Math.cos(toRad((y1 + y2) / 2)), toRad(y2 - y1)));
const SPEED = { car: 10, bike: 4, foot: 1.3 }; // metres a second

function routing(url) {
    const [, mode, kind, path] = url.pathname.match(/^\/routed-(\w+)\/(route|table)\/v1\/driving\/(.+)$/);
    const points = decodeURIComponent(path).split(";").map((p) => p.split(",").map(Number));
    if (points.some(([lng]) => lng < -30) && points.some(([lng]) => lng > 60)) return { code: "NoRoute" }; // across an ocean
    const time = (a, b) => metres(a, b) / SPEED[mode];
    if (kind === "table") return { code: "Ok", durations: points.map((a) => points.map((b) => time(a, b))) };
    const legs = points.slice(1).map((p, i) => ({ distance: metres(points[i], p), duration: time(points[i], p) }));
    const sum = (key) => legs.reduce((n, l) => n + l[key], 0);
    return {
        code: "Ok",
        routes: [{ distance: sum("distance"), duration: sum("duration"), legs, geometry: { coordinates: points } }],
        waypoints: points.map(() => ({ distance: 5 })),
    };
}

function weather() {
    const time = Array.from({ length: 16 }, (_, i) => new Date(Date.now() + i * 86400000).toISOString().slice(0, 10));
    const each = (first, rest) => time.map((_, i) => (i ? rest : first));
    return {
        current: { time: `${time[0]}T12:00`, temperature_2m: 21.4, apparent_temperature: 22.1, weather_code: 2, precipitation: 0, wind_speed_10m: 7 },
        daily: {
            time, weather_code: each(61, 1), temperature_2m_max: each(36, 24), temperature_2m_min: each(24, 14),
            precipitation_probability_max: each(80, 10), uv_index_max: each(9, 5),
        },
    };
}

const wiki = (url) => {
    const [lat, lng] = url.searchParams.get("ggscoord").split("|").map(Number);
    const page = (pageid, index, title, description) => ({ pageid, index, title, description, coordinates: [{ lat: lat + 0.004 * pageid, lon: lng + 0.004 }] });
    return { query: { pages: { 1: page(1, 0, "Old Fort", "Fort on a hill"), 2: page(2, 1, "Riverside Temple", "Hindu temple"), 3: page(3, 2, "Sample District", "District in a state") } } };
};

const places = (url) => [{ name: url.searchParams.get("q"), display_name: `${url.searchParams.get("q")}, Test Valley`, lat: "32.2500", lon: "77.1800" }];

const rates = () => ({
    result: "success",
    time_last_update_unix: Date.UTC(2026, 11, 1) / 1000,
    rates: { USD: 1, INR: 90, EUR: 0.9, JPY: 150, CHF: 0.8, IDR: 16000, AED: 3.67, GBP: 0.75 },
});

const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const handler = url.pathname.startsWith("/routed-") ? routing
        : url.pathname === "/v1/forecast" ? weather
        : url.pathname === "/w/api.php" ? wiki
        : url.pathname === "/search" ? places
        : url.pathname.startsWith("/v6/") ? rates
        : null;
    const body = handler ? handler(url) : "ok";
    res.writeHead(body.code === "NoRoute" ? 400 : 200, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
});

// The addresses to point the app at.
const travelEnv = (base) => ({ ROUTING_URL: base, WEATHER_URL: base, WIKI_URL: base, PLACES_URL: base, RATES_URL: base });

module.exports = { server, travelEnv };
if (require.main === module) server.listen(Number(process.env.PORT) || 8303);
