import { Link } from "react-router";
import EmptyState from "../components/ui/EmptyState.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { PATHS, tripPath } from "../constants/paths.js";
import Invitations from "../features/collab/Invitations.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { date, money } from "../utils/format.js";

export default function TripsPage() {
    const { data, error, reload } = useFetch("/trips");
    const today = new Date().toISOString().slice(0, 10);
    const trips = data?.trips || [];
    const groups = [
        ["Current and upcoming", trips.filter((t) => t.endDate >= today).reverse()],
        ["Past", trips.filter((t) => t.endDate < today)],
    ];

    return (
        <div className="container page">
            <header className="section-head">
                <div>
                    <p className="eyebrow">Planner</p>
                    <h1>Your trips</h1>
                </div>
                <Link className="btn btn-primary" to={PATHS.newTrip}>
                    Plan a new trip
                </Link>
            </header>
            <Invitations />
            {error && <LoadError error={error} onRetry={reload} />}
            {!data && !error && <Skeleton count={3} label="Loading your trips" />}
            {data && trips.length === 0 && (
                <EmptyState title="No trips yet">
                    <p>Create one and build it day by day.</p>
                </EmptyState>
            )}
            {groups.map(
                ([name, list]) =>
                    list.length > 0 && (
                        <section key={name} className="section" aria-label={name}>
                            <h2>{name}</h2>
                            <ul className="grid">
                                {list.map((t) => (
                                    <li key={t.id}>
                                        <article className="dest-card">
                                            <div className="body">
                                                <p className="eyebrow">
                                                    {t.destination}
                                                    {t.role !== "owner" && " · Shared with you"}
                                                </p>
                                                <h3 className="dest-title">
                                                    <Link to={tripPath(t.id)}>{t.title}</Link>
                                                </h3>
                                                <p className="muted small">
                                                    {date(t.startDate)} to {date(t.endDate)} · {t.dayCount} {t.dayCount === 1 ? "day" : "days"} · {t.travellers}{" "}
                                                    {t.travellers === 1 ? "traveller" : "travellers"}
                                                </p>
                                                <p className="meta">
                                                    <span>
                                                        {t.activityCount} {t.activityCount === 1 ? "activity" : "activities"}
                                                    </span>
                                                    <strong>
                                                        {money(t.cost.total, t.cost.currency)}
                                                        {t.cost.budget !== null && <span className="muted"> of {money(t.cost.budget, t.cost.currency)}</span>}
                                                    </strong>
                                                </p>
                                            </div>
                                        </article>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )
            )}
        </div>
    );
}
