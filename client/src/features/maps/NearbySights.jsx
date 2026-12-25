import { useState } from "react";
import Button from "../../components/ui/Button.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import { api } from "../../services/apiClient.js";

// Searches around one of the given `centres` [{ name, coordinates }]. Results are handed
// to `onFound` (to show them on a map); `onAdd` offers to put one into a trip.
export default function NearbySights({ centres, onFound, onAdd, addLabel = "Add" }) {
    const [at, setAt] = useState(0);
    const [radius, setRadius] = useState(5);
    const [state, setState] = useState({ busy: false, places: null, error: "" });
    const centre = centres[at] || centres[0];

    async function search() {
        setState({ busy: true, places: null, error: "" });
        onFound?.([]);
        try {
            const [lng, lat] = centre.coordinates;
            const { places } = await api.get(`/tools/nearby?lat=${lat}&lng=${lng}&radius=${radius}`);
            setState({ busy: false, places, error: "" });
            onFound?.(places.map((p) => ({ ...p, href: p.url, linkText: "Read on Wikipedia" })));
        } catch (err) {
            setState({ busy: false, places: null, error: err.message });
        }
    }

    return (
        <div className="nearby-search">
            <div className="inline-controls">
                {centres.length > 1 && (
                    <SelectField label="Near" value={at} onChange={(e) => setAt(Number(e.target.value))}>
                        {centres.map((c, i) => (
                            <option key={`${c.name}-${i}`} value={i}>
                                {c.name}
                            </option>
                        ))}
                    </SelectField>
                )}
                <SelectField label="Within" value={radius} onChange={(e) => setRadius(Number(e.target.value))}>
                    {[2, 5, 10].map((km) => (
                        <option key={km} value={km}>
                            {km} km
                        </option>
                    ))}
                </SelectField>
                <Button variant="ghost" busy={state.busy} onClick={search}>
                    Find nearby sights
                </Button>
            </div>
            {state.error && <p className="field-error" role="alert">{state.error}</p>}
            {state.places?.length === 0 && <p className="muted">No sights found there. Try a wider area.</p>}
            {state.places?.length > 0 && (
                <>
                    <ul className="found" aria-label="Sights nearby">
                        {state.places.map((p) => (
                            <li key={p.url}>
                                <div>
                                    <a href={p.url} target="_blank" rel="noopener noreferrer">
                                        {p.name}
                                    </a>
                                    <p className="muted small">{p.about}</p>
                                </div>
                                {onAdd && (
                                    <button type="button" className="btn btn-ghost btn-small" onClick={() => onAdd(p)} aria-label={`${addLabel}: ${p.name}`}>
                                        {addLabel}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                    <p className="muted small">Places and descriptions from Wikipedia (CC BY-SA). Check opening times before you go.</p>
                </>
            )}
        </div>
    );
}
