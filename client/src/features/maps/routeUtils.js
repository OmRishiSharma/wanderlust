import { duration } from "../trips/tripUtils.js";

export const MODES = [
    ["car", "By car"],
    ["foot", "On foot"],
    ["bike", "By bicycle"],
];
export const travelTime = (minutes) => duration(minutes) || "under a minute";
export const ROUTE_NOTE = "Times are estimates without traffic. Routes © OpenStreetMap contributors, via FOSSGIS / OSRM.";
