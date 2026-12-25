// Road, walking and cycling routes from the OpenStreetMap routing service run by FOSSGIS
// (OSRM). Its policy allows light use only: one request a second, cached.
const config = require("../../config");
const { getJson } = require("../../services/external");
const ExpressError = require("../../utils/ExpressError");

const MODES = ["car", "foot", "bike"];
const MAX_STOPS = 12;
const MAX_SNAP_M = 15000; // farther than this from any road means the route would be made up

const km = (metres) => Math.round(metres / 100) / 10;
const minutes = (seconds) => Math.round(seconds / 60);
const noRoute = () => new ExpressError(422, "No route by land connects these places with this way of travelling.");

async function call(kind, points, mode, query) {
    const coords = points.map(([lng, lat]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(";");
    const url = `${config.travel.routingUrl}/routed-${mode}/${kind}/v1/driving/${coords}?${query}`;
    const data = await getJson(url, { label: "The routing service", ttlMs: 24 * 60 * 60 * 1000, service: "routing" });
    if (data.code !== "Ok") throw noRoute();
    return data;
}

async function route(points, mode) {
    const data = await call("route", points, mode, "overview=simplified&geometries=geojson");
    const found = data.routes?.[0];
    if (!found || data.waypoints?.some((w) => w.distance > MAX_SNAP_M)) throw noRoute();
    return {
        distanceKm: km(found.distance),
        durationMin: minutes(found.duration),
        legs: found.legs.map((l) => ({ distanceKm: km(l.distance), durationMin: minutes(l.duration) })),
        line: found.geometry.coordinates,
    };
}

const timeOf = (order, matrix) => order.slice(1).reduce((sum, stop, i) => sum + (matrix[order[i]][stop] ?? Infinity), 0);

// The quickest order that still starts at the first stop: nearest neighbour, then repeatedly
// reverse or move pieces while that helps. Exact for the short days people plan.
function bestOrder(matrix) {
    const left = matrix.map((_, i) => i).slice(1);
    let order = [0];
    while (left.length) {
        const from = order.at(-1);
        left.sort((a, b) => (matrix[from][a] ?? Infinity) - (matrix[from][b] ?? Infinity));
        order.push(left.shift());
    }
    const improve = (candidate) => {
        if (timeOf(candidate, matrix) >= timeOf(order, matrix)) return false;
        order = candidate;
        return true;
    };
    let better = true;
    while (better) {
        better = false;
        for (let i = 1; i < order.length; i++) {
            for (let j = 1; j < order.length; j++) {
                if (i === j) continue;
                const moved = [...order];
                moved.splice(j, 0, ...moved.splice(i, 1));
                if (improve(moved)) better = true;
                if (j > i && improve([...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)])) better = true;
            }
        }
    }
    return order;
}

// Travel time between every pair of stops, in seconds (null where there is no route).
async function durations(points, mode) {
    return (await call("table", points, mode, "annotations=duration")).durations;
}

module.exports = { route, durations, bestOrder, timeOf, MODES, MAX_STOPS };
