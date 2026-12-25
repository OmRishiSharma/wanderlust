import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const TILES = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";

// Numbered markers for points [{ name, coordinates: [lng, lat] }].
export default function MapView({ points, label }) {
    const el = useRef(null);
    const map = useRef(null);
    const layer = useRef(null);

    useEffect(() => {
        map.current = L.map(el.current, { scrollWheelZoom: false }).setView([20, 0], 2);
        L.tileLayer(TILES, { maxZoom: 18, attribution: "Tiles &copy; Esri" }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
        return () => {
            map.current.remove();
            map.current = null;
        };
    }, []);

    useEffect(() => {
        layer.current.clearLayers();
        const bounds = [];
        points.forEach((p, i) => {
            if (!p.coordinates) return;
            const at = [p.coordinates[1], p.coordinates[0]];
            bounds.push(at);
            const popup = document.createElement("strong");
            popup.textContent = p.name;
            const icon = L.divIcon({ className: "map-pin", html: String(i + 1), iconSize: [30, 30] });
            L.marker(at, { icon, title: p.name, alt: p.name }).bindPopup(popup).addTo(layer.current);
        });
        if (bounds.length) map.current.fitBounds(bounds, { padding: [32, 32], maxZoom: 13, animate: false });
    }, [points]);

    return <div ref={el} className="map" role="region" aria-label={label} />;
}
