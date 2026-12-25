import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const TILES = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
const NONE = [];
const latLng = ([lng, lat]) => [lat, lng];

function popupFor(p) {
    const box = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = p.name;
    box.append(name);
    if (p.href) {
        const link = document.createElement("a");
        link.href = p.href;
        link.textContent = p.linkText || "Open";
        box.append(document.createElement("br"), link);
    }
    return box;
}

// Numbered markers for `points` [{ name, coordinates: [lng, lat], href? }], plain dots for
// `found` places, an optional route `line` and, with `onPick`, click-to-choose a location.
export default function MapView({ points, label, found = NONE, line = NONE, onPick }) {
    const el = useRef(null);
    const map = useRef(null);
    const layer = useRef(null);
    const pick = useRef(onPick);

    useEffect(() => {
        pick.current = onPick;
    }, [onPick]);

    useEffect(() => {
        map.current = L.map(el.current, { scrollWheelZoom: false }).setView([20, 0], 2);
        L.tileLayer(TILES, { maxZoom: 18, attribution: "Tiles &copy; Esri" }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
        map.current.on("click", (e) => {
            const at = e.latlng.wrap();
            pick.current?.([Number(at.lng.toFixed(5)), Number(at.lat.toFixed(5))]);
        });
        return () => {
            map.current.remove();
            map.current = null;
        };
    }, []);

    useEffect(() => {
        layer.current.clearLayers();
        const bounds = [];
        const add = (p, options, name = p.name) => {
            if (!p.coordinates) return;
            const at = latLng(p.coordinates);
            bounds.push(at);
            const marker = L.marker(at, { title: p.name, alt: p.name, ...options }).bindPopup(popupFor(p)).addTo(layer.current);
            marker.getElement()?.setAttribute("aria-label", name); // not just the pin's number
        };
        points.forEach((p, i) => add(p, { icon: L.divIcon({ className: "map-pin", html: String(i + 1), iconSize: [30, 30] }) }, `${i + 1}. ${p.name}`));
        found.forEach((p) => add(p, { icon: L.divIcon({ className: "map-dot", iconSize: [24, 24] }) }));
        if (line.length) {
            const path = line.map(latLng);
            bounds.push(...path);
            L.polyline(path, { className: "map-route", weight: 5 }).addTo(layer.current);
        }
        if (bounds.length) map.current.fitBounds(bounds, { padding: [32, 32], maxZoom: 13, animate: false });
    }, [points, found, line]);

    return <div ref={el} className={`map${onPick ? " picking" : ""}`} role="region" aria-label={label} />;
}
