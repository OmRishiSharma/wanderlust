import { onCLS, onFCP, onINP, onLCP, onTTFB } from "web-vitals";

// Reports how fast real visits are: the metric, its rating and which section was opened first.
export function reportVitals() {
    const page = window.location.pathname.split("/")[2] || "home";
    const send = ({ name, rating }) =>
        navigator.sendBeacon?.("/api/v1/vitals", new Blob([JSON.stringify({ metric: name, rating, page })], { type: "application/json" }));
    for (const watch of [onCLS, onFCP, onINP, onLCP, onTTFB]) watch(send);
}
