// The structured part of a WanderAI reply: what would be saved or changed, before it happens.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { destinationPath, tripPath } from "../../constants/paths.js";
import { useFetch } from "../../hooks/useFetch.js";
import { useSubmit } from "../../hooks/useSubmit.js";
import { money } from "../../utils/format.js";
import MapView from "../maps/MapView.jsx";
import { duration } from "../trips/tripUtils.js";

function Activities({ items, currency, marks }) {
    return (
        <ol className="attractions">
            {items.map((a, i) => (
                <li key={i}>
                    <h4>
                        {a.startTime && <span className="muted">{a.startTime} </span>}
                        {marks?.(a)?.title || a.title}
                        {marks && <span className="badge">{marks(a) ? "Kept" : "New"}</span>}
                    </h4>
                    <p className="muted small">{[duration(a.durationMinutes), a.cost ? `about ${money(a.cost, currency)}` : null, a.notes].filter(Boolean).join(" · ")}</p>
                </li>
            ))}
        </ol>
    );
}

function Plan({ data, message, onSave }) {
    const [day, setDay] = useState(1);
    const { plan, currency } = data;
    const current = plan.days[day - 1] || plan.days[0];
    const points = useMemo(() => current.activities.filter((a) => a.coordinates).map((a) => ({ name: a.title, coordinates: a.coordinates })), [current]);
    const total = plan.days.flatMap((d) => d.activities).reduce((sum, a) => sum + (a.cost || 0), 0);
    const [soon] = useState(() => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
    const { busy, error, submit } = useSubmit((values) =>
        onSave({ startDate: values.startDate, travellers: Number(values.travellers), budget: values.budget === "" ? null : Number(values.budget) })
    );

    return (
        <>
            <h3>{plan.title}</h3>
            <p className="muted small">
                {plan.destination} · {plan.days.length} {plan.days.length === 1 ? "day" : "days"}
                {total > 0 && ` · activities about ${money(total, currency)}`}
            </p>
            <ul className="chips" aria-label="Days">
                {plan.days.map((d) => (
                    <li key={d.number}>
                        <button type="button" className="chip" aria-pressed={d.number === current.number} onClick={() => setDay(d.number)}>
                            Day {d.number}
                        </button>
                    </li>
                ))}
            </ul>
            {current.title && <p>{current.title}</p>}
            {current.activities.length ? <Activities items={current.activities} currency={currency} /> : <p className="muted">A free day.</p>}
            {points.length > 0 && <MapView points={points} label={`Map of day ${current.number}`} />}
            {message.savedTripId ? (
                <p>
                    Saved. <Link to={tripPath(message.savedTripId)}>Open the trip</Link>
                </p>
            ) : (
                <form onSubmit={submit} className="save-trip">
                    <h3>Save trip</h3>
                    <Alert>{error}</Alert>
                    <TextField label="Start date" name="startDate" type="date" defaultValue={soon} required />
                    <TextField label="Travellers" name="travellers" type="number" min={1} max={50} defaultValue={1} required />
                    <TextField label={`Budget (${currency}, optional)`} name="budget" type="number" min={0} step="any" />
                    <Button type="submit" busy={busy}>
                        Save trip
                    </Button>
                </form>
            )}
        </>
    );
}

function Changes({ data, message, onApply }) {
    const { data: current, error } = useFetch(message.savedTripId ? null : `/trips/${data.tripId}`);
    const { busy, error: applyError, submit } = useSubmit(onApply);
    if (message.savedTripId) {
        return (
            <p>
                Changes applied. <Link to={tripPath(message.savedTripId)}>Open the trip</Link>
            </p>
        );
    }
    if (error) return <p className="muted">That trip is no longer available.</p>;
    if (!current) return <Skeleton variant="block" label="Loading the current plan" />;
    return (
        <form onSubmit={submit}>
            <p className="muted small">Proposed for {current.trip.title}. Nothing changes until you apply it.</p>
            {data.changes.days.map((day) => {
                const before = current.trip.days[day.number - 1]?.activities || [];
                const kept = (a) => before.find((b) => b.id === a.keepId);
                const removed = before.filter((b) => !day.activities.some((a) => a.keepId === b.id));
                return (
                    <section key={day.number} aria-label={`Day ${day.number}`}>
                        <h3>
                            Day {day.number}
                            {day.title && ` · ${day.title}`}
                        </h3>
                        <Activities items={day.activities} currency={data.currency} marks={kept} />
                        {removed.length > 0 && <p className="warn small">Removes: {removed.map((a) => a.title).join(", ")}</p>}
                    </section>
                );
            })}
            <Alert>{applyError}</Alert>
            <Button type="submit" busy={busy}>
                Apply to my trip
            </Button>
        </form>
    );
}

function Budget({ data }) {
    const { items, total, perTraveller } = data.budget;
    return (
        <table className="data-table">
            <caption>Estimated budget</caption>
            <tbody>
                {items.map((i, index) => (
                    <tr key={index}>
                        <th scope="row">
                            {i.category}
                            {i.note && <span className="muted small"> {i.note}</span>}
                        </th>
                        <td>{money(i.amount, data.currency)}</td>
                    </tr>
                ))}
            </tbody>
            <tfoot>
                <tr>
                    <th scope="row">Total</th>
                    <td>{money(total, data.currency)}</td>
                </tr>
                {perTraveller !== total && (
                    <tr>
                        <th scope="row">Per traveller</th>
                        <td>{money(perTraveller, data.currency)}</td>
                    </tr>
                )}
            </tfoot>
        </table>
    );
}

function Packing({ data }) {
    return data.packing.map((group) => (
        <fieldset key={group.category} className="checklist">
            <legend>{group.category}</legend>
            {group.items.map((item) => (
                <label key={item}>
                    <input type="checkbox" /> {item}
                </label>
            ))}
        </fieldset>
    ));
}

function Comparison({ data }) {
    const { places, rows, verdict } = data.comparison;
    return (
        <>
            <div className="scroll-x" tabIndex={0} role="region" aria-label="Comparison">
                <table className="data-table compare">
                    <thead>
                        <tr>
                            <td />
                            {places.map((p) => (
                                <th key={p} scope="col">
                                    {p}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r) => (
                            <tr key={r.aspect}>
                                <th scope="row">{r.aspect}</th>
                                {places.map((p, i) => (
                                    <td key={p}>{r.values[i] || "–"}</td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {verdict && <p>{verdict}</p>}
        </>
    );
}

function Suggestions({ data, onPick }) {
    return (
        <ol className="attractions">
            {data.suggestions.map((s) => (
                <li key={s.name}>
                    <h3>{s.slug ? <Link to={destinationPath(s.slug)}>{s.name}</Link> : s.name}</h3>
                    <p className="muted">{[s.country, s.why].filter(Boolean).join(" · ")}</p>
                    <button type="button" className="chip" onClick={() => onPick(`Plan 3 days in ${s.name}`)}>
                        Plan 3 days here
                    </button>
                </li>
            ))}
        </ol>
    );
}

const VIEWS = { plan: Plan, changes: Changes, budget: Budget, packing: Packing, comparison: Comparison, suggestions: Suggestions };
export const PREVIEW_TITLES = {
    plan: "Itinerary preview",
    changes: "Proposed changes",
    budget: "Budget estimate",
    packing: "Packing list",
    comparison: "Comparison",
    suggestions: "Suggested places",
};

export default function Preview({ message, ...actions }) {
    const View = VIEWS[message.data.kind];
    return <View key={message.id} data={message.data} message={message} {...actions} />;
}
