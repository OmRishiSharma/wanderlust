import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import Button from "../components/ui/Button.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import Modal from "../components/ui/Modal.jsx";
import SelectField from "../components/ui/SelectField.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import TextField from "../components/ui/TextField.jsx";
import { useToast } from "../components/ui/toastContext.js";
import { budgetPath, PATHS, tripPath } from "../constants/paths.js";
import Converter from "../features/currency/Converter.jsx";
import CollabPanel from "../features/collab/CollabPanel.jsx";
import { useTripLive } from "../hooks/useTripLive.js";
import MapView from "../features/maps/MapView.jsx";
import NearbySights from "../features/maps/NearbySights.jsx";
import DayRoute from "../features/trips/DayRoute.jsx";
import Weather from "../features/weather/Weather.jsx";
import ActivityForm from "../features/trips/ActivityForm.jsx";
import CostSummary from "../features/trips/CostSummary.jsx";
import Timeline from "../features/trips/Timeline.jsx";
import TripForm from "../features/trips/TripForm.jsx";
import { shareLink } from "../features/trips/tripUtils.js";
import { useFetch } from "../hooks/useFetch.js";
import { useSubmit } from "../hooks/useSubmit.js";
import { api } from "../services/apiClient.js";
import { date } from "../utils/format.js";

export default function TripPage() {
    const { id } = useParams();
    const { data, error, reload } = useFetch(`/trips/${encodeURIComponent(id)}`);

    if (error) {
        return (
            <div className="container page">
                <LoadError as="h1" error={error} onRetry={reload} />
                <p>
                    <Link to={PATHS.trips}>Back to your trips</Link>
                </p>
            </div>
        );
    }
    if (!data || data.trip.id !== id) {
        return (
            <div className="container page">
                <Skeleton variant="block" count={3} label="Loading trip" />
            </div>
        );
    }
    return <Planner key={id} initial={data.trip} />;
}

function Planner({ initial }) {
    const [trip, setTrip] = useState(initial);
    const [dialog, setDialog] = useState(null); // { kind, day, activity }
    const [mapDay, setMapDay] = useState(0); // 0 = whole trip
    const [line, setLine] = useState([]); // route of the day on the map
    const [found, setFound] = useState([]); // nearby sights on the map
    const [addTo, setAddTo] = useState(1); // day that nearby sights are added to
    const navigate = useNavigate();
    const notify = useToast();
    const close = () => setDialog(null);
    const done = (next) => {
        setTrip(next);
        close();
    };

    useEffect(() => {
        const before = document.title;
        document.title = `${trip.title} · Wanderlust`; // also names the exported PDF
        return () => {
            document.title = before;
        };
    }, [trip.title]);

    // who is on the trip, their suggestions and votes; refreshed with every change
    const collab = useFetch(`/trips/${trip.id}/members`);
    const [people, setPeople] = useState(null);
    const [seenPeople, setSeenPeople] = useState(null);
    if (collab.data !== seenPeople) {
        setSeenPeople(collab.data);
        if (collab.data) setPeople(collab.data);
    }
    const role = people?.role || trip.role;
    const canEdit = role !== "viewer";
    const isOwner = role === "owner";
    const together = (people?.members.length || 0) > 1;

    const { reload: reloadPeople } = collab;
    const refresh = useCallback(async () => {
        try {
            setTrip((await api.get(`/trips/${initial.id}`)).trip);
            reloadPeople();
        } catch (err) {
            if (err.status === 404) {
                notify("You are no longer on this trip.");
                navigate(PATHS.trips);
            }
        }
    }, [initial.id, reloadPeople, notify, navigate]);
    useTripLive(trip.id, together || people?.invitations.length > 0, refresh);

    async function vote(target, on) {
        try {
            setPeople(await api.put(`/trips/${trip.id}/votes/${target}`, { on }));
        } catch (err) {
            notify(err.message);
        }
    }

    async function run(request) {
        try {
            const result = await request();
            if (result?.trip) setTrip(result.trip);
            return result;
        } catch (err) {
            notify(err.message);
            return null;
        }
    }

    const base = `/trips/${trip.id}`;
    const actions = {
        add: (day) => setDialog({ kind: "activity", day }),
        edit: (day, activity) => setDialog({ kind: "activity", day, activity }),
        rename: (day) => setDialog({ kind: "day", day }),
        remove: (activity) => setDialog({ kind: "remove", activity }),
        move: (activityId, dayId, index) => run(() => api.put(`${base}/activities/${activityId}/position`, { dayId, index })),
    };

    async function duplicate() {
        const result = await run(() => api.post(`${base}/duplicate`));
        if (result) {
            notify("Trip duplicated");
            navigate(tripPath(result.trip.id));
        }
    }

    async function share() {
        const result = await run(() => api.post(`${base}/share`));
        if (result) {
            setTrip((t) => ({ ...t, shareToken: result.token, shared: true }));
            setDialog({ kind: "share" });
        }
    }

    const points = useMemo(
        () =>
            trip.days
                .filter((d) => !mapDay || d.number === mapDay)
                .flatMap((d) => d.activities)
                .filter((a) => a.coordinates)
                .map((a) => ({ name: a.title, coordinates: a.coordinates })),
        [trip.days, mapDay]
    );
    // places to look around and to take the weather from: the destination, then planned spots
    const centres = useMemo(
        () => [
            ...(trip.guide?.coordinates ? [{ name: trip.guide.name, coordinates: trip.guide.coordinates }] : []),
            ...trip.days.flatMap((d) => d.activities).filter((a) => a.coordinates).map((a) => ({ name: a.title, coordinates: a.coordinates })),
        ],
        [trip.guide, trip.days]
    );
    const shownDay = trip.days.find((d) => d.number === mapDay);
    const showDay = (n) => {
        setMapDay(n);
        setLine([]);
    };
    async function addSight(place) {
        const day = trip.days[addTo - 1] || trip.days[0];
        const [lng, lat] = place.coordinates;
        const result = await run(() => api.post(`${base}/days/${day.id}/activities`, { title: place.name, type: "sight", placeName: place.name, lat, lng }));
        if (result) notify(`Added to day ${day.number}`);
    }
    const nights = trip.dayCount;

    return (
        <div className="container page trip">
            <header className="trip-head">
                <p className="eyebrow">{trip.destination}</p>
                <h1>{trip.title}</h1>
                <p className="muted">
                    {date(trip.startDate)} to {date(trip.endDate)} · {nights} {nights === 1 ? "day" : "days"} · {trip.travellers}{" "}
                    {trip.travellers === 1 ? "traveller" : "travellers"}
                </p>
                {trip.description && <p className="lead">{trip.description}</p>}
                <div className="actions no-print">
                    {isOwner && (
                        <Button variant="ghost" onClick={() => setDialog({ kind: "trip" })}>
                            Edit trip
                        </Button>
                    )}
                    <Link className="btn btn-primary" to={`${PATHS.assistant}?trip=${trip.id}`}>
                        Ask WanderAI
                    </Link>
                    <Link className="btn btn-ghost" to={budgetPath(trip.id)}>
                        Budget & expenses
                    </Link>
                    <Button variant="ghost" onClick={duplicate}>
                        Duplicate
                    </Button>
                    {isOwner && (
                        <Button variant="ghost" onClick={share}>
                            Share
                        </Button>
                    )}
                    <Button variant="ghost" onClick={() => window.print()} title="Choose “Save as PDF” in the print window">
                        Export PDF
                    </Button>
                    {isOwner && (
                        <Button variant="ghost" onClick={() => setDialog({ kind: "delete" })}>
                            Delete trip
                        </Button>
                    )}
                    {trip.guide && (
                        <Link className="btn btn-ghost" to={`/destinations/${trip.guide.slug}`}>
                            {trip.guide.name} guide
                        </Link>
                    )}
                </div>
            </header>

            <CostSummary cost={trip.cost} travellers={trip.travellers} />

            {canEdit ? (
                <p className="muted small no-print">Drag activities to reorder them or move them between days, or use the arrow buttons.</p>
            ) : (
                <p className="role-note no-print">You can view this trip, suggest places and vote. Ask the owner if you need to change it.</p>
            )}
            {trip.days.map((day, i) => (
                <Timeline key={day.id} day={day} total={trip.cost.perDay[i]} currency={trip.cost.currency} actions={canEdit ? actions : undefined} votes={people?.votes} onVote={together ? vote : undefined} />
            ))}

            {centres.length > 0 && (
                <>
                    <section className="panel no-print" aria-labelledby="map-title">
                        <h2 id="map-title">Map and routes</h2>
                        <ul className="chips" aria-label="Show on the map">
                            {[0, ...trip.days.map((d) => d.number)].map((n) => (
                                <li key={n}>
                                    <button type="button" className="chip" aria-pressed={mapDay === n} onClick={() => showDay(n)}>
                                        {n ? `Day ${n}` : "Whole trip"}
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <MapView points={points} found={found} line={line} label="Map of planned activities" />
                        {shownDay ? (
                            // a new key drops the old route whenever the day's plan changes
                            <DayRoute
                                key={shownDay.activities.map((a) => `${a.id}:${a.coordinates}`).join()}
                                tripId={trip.id}
                                day={shownDay}
                                canEdit={canEdit}
                                onLine={setLine}
                                onApplied={(next) => {
                                    setTrip(next);
                                    setLine([]);
                                    notify("Visit order updated");
                                }}
                            />
                        ) : (
                            <p className="muted small">Choose a day to see its route, travel times and a suggested visit order.</p>
                        )}
                    </section>
                    <section className="panel no-print" aria-labelledby="nearby-title">
                        <h2 id="nearby-title">Nearby sights</h2>
                        {canEdit && (
                        <SelectField label="Add sights to" value={addTo} onChange={(e) => setAddTo(Number(e.target.value))}>
                            {trip.days.map((d) => (
                                <option key={d.id} value={d.number}>
                                    Day {d.number}
                                </option>
                            ))}
                        </SelectField>
                        )}
                        <NearbySights centres={centres} onFound={setFound} onAdd={canEdit ? addSight : undefined} addLabel="Add" />
                    </section>
                    <section className="panel no-print" aria-labelledby="weather-title">
                        <h2 id="weather-title">Weather for your dates</h2>
                        <Weather coordinates={centres[0].coordinates} from={trip.startDate.slice(0, 10)} to={trip.endDate.slice(0, 10)} />
                    </section>
                </>
            )}
            {centres.length === 0 && (
                <p className="muted no-print">Give an activity a location (“Find on the map”) to see the map, routes, nearby sights and weather.</p>
            )}
            {trip.cost.total > 0 && (
                <section className="panel no-print" aria-labelledby="convert-title">
                    <h2 id="convert-title">Cost in another currency</h2>
                    <Converter key={trip.cost.total} amount={trip.cost.total} from={trip.cost.currency} to={trip.cost.currency === "USD" ? "EUR" : "USD"} amountLabel="Planned cost" />
                </section>
            )}

            {people && (
                <CollabPanel
                    tripId={trip.id}
                    data={people}
                    onData={setPeople}
                    onVote={vote}
                    onLeft={() => (notify("You left the trip"), navigate(PATHS.trips))}
                    onError={notify}
                />
            )}

            <Modal open={dialog?.kind === "activity"} title={dialog?.activity ? "Edit activity" : `Add to day ${dialog?.day?.number}`} onClose={close}>
                {dialog?.kind === "activity" && <ActivityForm trip={trip} day={dialog.day} activity={dialog.activity} onSaved={done} />}
            </Modal>
            <Modal open={dialog?.kind === "trip"} title="Edit trip" onClose={close}>
                {dialog?.kind === "trip" && <EditTrip trip={trip} onSaved={done} />}
            </Modal>
            <Modal open={dialog?.kind === "day"} title={`Name day ${dialog?.day?.number}`} onClose={close}>
                {dialog?.kind === "day" && <DayName base={base} day={dialog.day} onSaved={done} />}
            </Modal>
            <Modal open={dialog?.kind === "remove"} title="Delete activity?" onClose={close}>
                {dialog?.kind === "remove" && (
                    <>
                        <p>{dialog.activity.title} will be removed from the plan.</p>
                        <Button
                            onClick={() => {
                                run(() => api.delete(`${base}/activities/${dialog.activity.id}`));
                                close();
                            }}
                        >
                            Yes, delete
                        </Button>
                    </>
                )}
            </Modal>
            <Modal open={dialog?.kind === "delete"} title="Delete this trip?" onClose={close}>
                <p>The whole itinerary will be removed. This cannot be undone.</p>
                <Button
                    onClick={async () => {
                        if (await run(() => api.delete(base))) {
                            notify("Trip deleted");
                            navigate(PATHS.trips);
                        }
                    }}
                >
                    Yes, delete trip
                </Button>
            </Modal>
            <Modal open={dialog?.kind === "share"} title="Share this itinerary" onClose={close}>
                {dialog?.kind === "share" && trip.shareToken && (
                    <>
                        <p>Anyone with this link can read the plan. Your notes, costs, budget and name are not shown.</p>
                        <TextField label="Link" readOnly value={shareLink(trip.shareToken)} onFocus={(e) => e.target.select()} />
                        <div className="actions">
                            <Button
                                onClick={() =>
                                    navigator.clipboard
                                        ?.writeText(shareLink(trip.shareToken))
                                        .then(() => notify("Link copied"))
                                        .catch(() => notify("Select the link and copy it"))
                                }
                            >
                                Copy link
                            </Button>
                            <Button
                                variant="ghost"
                                onClick={async () => {
                                    if (await run(() => api.delete(`${base}/share`))) {
                                        setTrip((t) => ({ ...t, shareToken: null, shared: false }));
                                        close();
                                        notify("Sharing stopped. The old link no longer works.");
                                    }
                                }}
                            >
                                Stop sharing
                            </Button>
                        </div>
                    </>
                )}
            </Modal>
        </div>
    );
}

function EditTrip({ trip, onSaved }) {
    const places = useFetch("/destinations?limit=200");
    const initial = { ...trip, budget: trip.cost.budget, currency: trip.cost.currency };
    return (
        <TripForm
            initial={initial}
            places={places.data?.destinations || []}
            submitLabel="Save trip"
            save={async (body) => onSaved((await api.patch(`/trips/${trip.id}`, body)).trip)}
        />
    );
}

function DayName({ base, day, onSaved }) {
    const { busy, error, submit } = useSubmit(async ({ title }) => onSaved((await api.patch(`${base}/days/${day.id}`, { title })).trip));
    return (
        <form onSubmit={submit}>
            {error && <p className="field-error">{error}</p>}
            <TextField label="Day title" name="title" defaultValue={day.title} maxLength={120} placeholder="Explore Old Manali" />
            <Button type="submit" busy={busy}>
                Save
            </Button>
        </form>
    );
}
