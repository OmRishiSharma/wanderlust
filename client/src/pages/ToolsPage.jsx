import { useMemo, useState } from "react";
import Button from "../components/ui/Button.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import SelectField from "../components/ui/SelectField.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import Converter from "../features/currency/Converter.jsx";
import MapView from "../features/maps/MapView.jsx";
import RouteSummary from "../features/maps/RouteSummary.jsx";
import { MODES } from "../features/maps/routeUtils.js";
import Weather from "../features/weather/Weather.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { api } from "../services/apiClient.js";

const MAX_STOPS = 6;

export default function ToolsPage() {
    const { data, error, reload } = useFetch("/destinations?limit=200&sort=name");
    const places = useMemo(() => (data?.destinations || []).filter((d) => d.coordinates), [data]);

    return (
        <div className="container page">
            <header>
                <p className="eyebrow">Smart tools</p>
                <h1>Travel tools</h1>
            </header>
            {error && <LoadError error={error} onRetry={reload} />}
            {!data && !error && <Skeleton variant="block" count={2} label="Loading tools" />}
            {places.length > 1 && (
                <>
                    <RoutePlanner places={places} />
                    <DestinationWeather places={places} />
                </>
            )}
            <section className="panel" aria-labelledby="currency-title">
                <h2 id="currency-title">Currency converter</h2>
                <Converter />
            </section>
        </div>
    );
}

function options(places) {
    return places.map((p) => (
        <option key={p.slug} value={p.slug}>
            {p.name}, {p.country}
        </option>
    ));
}

function RoutePlanner({ places }) {
    const [stops, setStops] = useState(() => ["jaipur", "manali"].map((slug, i) => (places.some((p) => p.slug === slug) ? slug : places[i].slug)));
    const [mode, setMode] = useState("car");
    const [state, setState] = useState({ busy: false, route: null, names: [], error: "" });
    const chosen = useMemo(() => stops.map((slug) => places.find((p) => p.slug === slug)), [stops, places]);
    const clear = () => setState({ busy: false, route: null, names: [], error: "" });
    const change = (next) => {
        setStops(next);
        clear();
    };

    async function find(event) {
        event.preventDefault();
        setState({ busy: true, route: null, names: [], error: "" });
        try {
            const points = chosen.map((p) => p.coordinates.join(",")).join(";");
            const route = await api.get(`/tools/route?points=${points}&mode=${mode}`);
            setState({ busy: false, route, names: chosen.map((p) => p.name), error: "" });
        } catch (err) {
            setState({ busy: false, route: null, names: [], error: err.message });
        }
    }

    return (
        <section className="panel" aria-labelledby="route-title">
            <h2 id="route-title">Route between destinations</h2>
            <form onSubmit={find}>
                <div className="form-grid">
                    {stops.map((slug, i) => (
                        <div key={i} className="stop">
                            <SelectField label={`Stop ${i + 1}`} value={slug} onChange={(e) => change(stops.map((s, j) => (j === i ? e.target.value : s)))}>
                                {options(places)}
                            </SelectField>
                            {stops.length > 2 && (
                                <button type="button" className="btn btn-ghost btn-small" onClick={() => change(stops.filter((_, j) => j !== i))} aria-label={`Remove stop ${i + 1}`}>
                                    Remove
                                </button>
                            )}
                        </div>
                    ))}
                    <SelectField
                        label="Travelling"
                        value={mode}
                        onChange={(e) => {
                            setMode(e.target.value);
                            clear();
                        }}
                    >
                        {MODES.map(([v, label]) => (
                            <option key={v} value={v}>
                                {label}
                            </option>
                        ))}
                    </SelectField>
                </div>
                <div className="actions">
                    <Button type="submit" busy={state.busy}>
                        Find route
                    </Button>
                    {stops.length < MAX_STOPS && (
                        <Button type="button" variant="ghost" onClick={() => change([...stops, places.find((p) => !stops.includes(p.slug))?.slug || places[0].slug])}>
                            Add a stop
                        </Button>
                    )}
                </div>
            </form>
            {state.error && <p className="field-error" role="alert">{state.error}</p>}
            {state.route && <RouteSummary route={state.route} names={state.names} />}
            <MapView points={chosen} line={state.route?.line} label="Map of the route between destinations" />
        </section>
    );
}

function DestinationWeather({ places }) {
    const [slug, setSlug] = useState(places[0].slug);
    const place = places.find((p) => p.slug === slug);
    return (
        <section className="panel" aria-labelledby="weather-title">
            <h2 id="weather-title">Weather</h2>
            <SelectField label="Destination" value={slug} onChange={(e) => setSlug(e.target.value)}>
                {options(places)}
            </SelectField>
            <Weather key={slug} coordinates={place.coordinates} />
        </section>
    );
}
