import { useMemo, useState } from "react";
import Button from "../../components/ui/Button.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { api } from "../../services/apiClient.js";
import MapView from "./MapView.jsx";

// Choose a location by searching for its name or clicking the map.
// value: { name, lat, lng } (lat/lng may be ""), around: [lng, lat] to start from.
export default function PlacePicker({ value, around, onChange }) {
    const [q, setQ] = useState("");
    const [state, setState] = useState({ busy: false, results: null, error: "" });

    async function search() {
        if (q.trim().length < 2) return;
        setState({ busy: true, results: null, error: "" });
        try {
            const { places } = await api.get(`/tools/places?q=${encodeURIComponent(q.trim())}`);
            setState({ busy: false, results: places, error: "" });
        } catch (err) {
            setState({ busy: false, results: null, error: err.message });
        }
    }

    const points = useMemo(() => {
        if (value.lat !== "" && value.lng !== "") return [{ name: value.name || "Chosen location", coordinates: [Number(value.lng), Number(value.lat)] }];
        return [];
    }, [value.lat, value.lng, value.name]);
    const start = useMemo(() => (!points.length && around ? [{ name: "Destination", coordinates: around }] : []), [points.length, around]);

    return (
        <div className="picker">
            <div className="picker-search">
                <TextField
                    label="Find a place by name"
                    value={q}
                    maxLength={120}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault(); // search, do not save the form around us
                            search();
                        }
                    }}
                />
                <Button variant="ghost" type="button" busy={state.busy} onClick={search}>
                    Search
                </Button>
            </div>
            {state.error && <p className="field-error">{state.error}</p>}
            {state.results?.length === 0 && <p className="muted small">Nothing found. Try another name, or click the map.</p>}
            {state.results?.length > 0 && (
                <ul className="choices" aria-label="Search results">
                    {state.results.map((p) => (
                        <li key={`${p.address}${p.coordinates}`}>
                            <button
                                type="button"
                                onClick={() => {
                                    onChange({ name: p.name.slice(0, 160), lat: p.coordinates[1], lng: p.coordinates[0] });
                                    setState((s) => ({ ...s, results: null }));
                                }}
                            >
                                <strong>{p.name}</strong>
                                <span className="muted small">{p.address}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <MapView points={points} found={start} label="Choose a location on the map" onPick={([lng, lat]) => onChange({ ...value, lat, lng })} />
            <p className="muted small">Click the map to set the location. Search results © OpenStreetMap contributors.</p>
        </div>
    );
}
