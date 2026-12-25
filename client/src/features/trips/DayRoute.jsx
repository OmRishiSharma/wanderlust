import { useEffect, useState } from "react";
import Button from "../../components/ui/Button.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import { api } from "../../services/apiClient.js";
import RouteSummary from "../maps/RouteSummary.jsx";
import { MODES, travelTime } from "../maps/routeUtils.js";

// The route through one day, and a quicker order when there is one.
export default function DayRoute({ tripId, day, onLine, onApplied, canEdit = true }) {
    const [mode, setMode] = useState("car");
    const [state, setState] = useState({ busy: false, route: null, error: "" });

    useEffect(() => onLine([]), [onLine]); // a changed plan starts without the old line on the map

    async function load(chosen) {
        setState({ busy: true, route: null, error: "" });
        onLine([]);
        try {
            const route = await api.get(`/trips/${tripId}/days/${day.id}/route?mode=${chosen}`);
            setState({ busy: false, route, error: "" });
            onLine(route.line);
        } catch (err) {
            setState({ busy: false, route: null, error: err.message });
        }
    }

    async function apply() {
        try {
            const { trip } = await api.put(`/trips/${tripId}/days/${day.id}/order`, { activityIds: state.route.suggestion.activityIds });
            onApplied(trip);
        } catch (err) {
            setState((s) => ({ ...s, error: err.message }));
        }
    }

    const { route, busy, error } = state;
    return (
        <div className="day-route">
            <div className="inline-controls">
                <SelectField
                    label="Travelling"
                    value={mode}
                    onChange={(e) => {
                        setMode(e.target.value);
                        if (route) load(e.target.value);
                    }}
                >
                    {MODES.map(([v, label]) => (
                        <option key={v} value={v}>
                            {label}
                        </option>
                    ))}
                </SelectField>
                <Button variant="ghost" busy={busy} onClick={() => load(mode)}>
                    Show route for day {day.number}
                </Button>
            </div>
            {error && <p className="field-error" role="alert">{error}</p>}
            {route && (
                <>
                    <RouteSummary route={route} names={route.stops.map((s) => s.title)} />
                    {route.skipped > 0 && (
                        <p className="muted small">
                            {route.skipped} {route.skipped === 1 ? "activity has" : "activities have"} no location and {route.skipped === 1 ? "is" : "are"} left out.
                        </p>
                    )}
                    {route.suggestion && (
                        <div className="suggestion">
                            <p>
                                <strong>Suggested visit order</strong> saves about {travelTime(route.suggestion.savedMin)}: {route.suggestion.titles.join(" → ")}
                            </p>
                            <p className="muted small">It only looks at travel time. Start times and opening hours are not changed or checked.</p>
                            {canEdit && (
                                <Button variant="ghost" onClick={apply}>
                                    Use this order
                                </Button>
                            )}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
