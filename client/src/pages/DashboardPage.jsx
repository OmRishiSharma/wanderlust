import { Link } from "react-router";
import EmptyState from "../components/ui/EmptyState.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { PATHS, tripPath } from "../constants/paths.js";
import VerifyBanner from "../features/auth/VerifyBanner.jsx";
import { useAuth } from "../features/auth/authContext.js";
import SpendingChart from "../features/budget/SpendingChart.jsx";
import DestinationCard from "../features/destinations/DestinationCard.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { date, money, sized } from "../utils/format.js";

const daysUntil = (value) => Math.ceil((new Date(value) - Date.now()) / 86400000);
const countdown = (checkIn) => {
    const days = daysUntil(checkIn);
    return days > 1 ? `In ${days} days` : days === 1 ? "Tomorrow" : "Under way";
};

export default function DashboardPage() {
    const { user } = useAuth();
    const { data, error, loading, reload } = useFetch("/me/dashboard");

    return (
        <div className="container page">
            <header className="section-head">
                <div>
                    <p className="eyebrow">Your dashboard</p>
                    <h1>Welcome, {user.displayName || user.username}</h1>
                </div>
                <ul className="chips" aria-label="Account">
                    <li>
                        <a className="chip" href="/trips">
                            All bookings
                        </a>
                    </li>
                    <li>
                        <a className="chip" href="/favourites">
                            Favourite stays
                        </a>
                    </li>
                    <li>
                        <Link className="chip" to={PATHS.profile}>
                            Edit profile
                        </Link>
                    </li>
                </ul>
            </header>

            <VerifyBanner />
            {error && <LoadError error={error} onRetry={reload} />}
            {loading && !data && <Skeleton variant="block" count={2} label="Loading your dashboard" />}
            {data && <Overview data={data} />}
        </div>
    );
}

function Overview({ data: { upcoming, savedDestinations, savedStays, activity, spending, recommended = [], trips = [] } }) {
    const sixMonths = spending.months.reduce((sum, m) => sum + m.total, 0);
    return (
        <>
            <dl className="stats">
                <div className="panel">
                    <dt>Upcoming stays</dt>
                    <dd>{upcoming.length}</dd>
                </div>
                <div className="panel">
                    <dt>Saved places</dt>
                    <dd>{savedDestinations.length + savedStays.length}</dd>
                </div>
                <div className="panel">
                    <dt>Spend, last 6 months</dt>
                    <dd>{money(sixMonths, spending.currency)}</dd>
                </div>
            </dl>

            <div className="dashboard">
                <section className="panel wide" aria-labelledby="planned">
                    <div className="section-head">
                        <h2 id="planned">Your trips</h2>
                        <Link to={PATHS.newTrip}>Plan a new trip</Link>
                    </div>
                    {trips.length === 0 ? (
                        <p className="muted">No upcoming trips planned.</p>
                    ) : (
                        <ul className="timeline">
                            {trips.map((t) => (
                                <li key={t.id}>
                                    <Link to={tripPath(t.id)}>{t.title}</Link>
                                    <span className="muted small">
                                        {t.destination} · {date(t.startDate)} · {t.dayCount} {t.dayCount === 1 ? "day" : "days"}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
                <section className="panel" aria-labelledby="upcoming">
                    <h2 id="upcoming">Upcoming stays</h2>
                    {upcoming.length === 0 ? (
                        <EmptyState title="No stays booked">
                            <p>
                                <a href="/listings">Find a stay</a>
                            </p>
                        </EmptyState>
                    ) : (
                        <ul className="rows">
                            {upcoming.map((t) => (
                                <li key={t.id}>
                                    <img src={sized(t.image, 240)} alt="" loading="lazy" />
                                    <div>
                                        <h3>
                                            <a href={`/listings/${t.stayId}`}>{t.title}</a>
                                        </h3>
                                        <p className="muted small">{t.location}</p>
                                        <p className="small">
                                            {date(t.checkIn)} to {date(t.checkOut)} · {money(t.total, t.currency)}
                                        </p>
                                    </div>
                                    <span className="badge badge-ok">{countdown(t.checkIn)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <section className="panel" aria-labelledby="spending">
                    <h2 id="spending">Spending overview</h2>
                    <p className="muted small">Confirmed bookings by check-in month, converted to {spending.currency}.</p>
                    <SpendingChart months={spending.months} currency={spending.currency} />
                    {spending.later > 0 && <p className="small">Booked for later months: {money(spending.later, spending.currency)}</p>}
                </section>

                <section className="panel wide" aria-labelledby="saved">
                    <h2 id="saved">Saved places</h2>
                    {savedDestinations.length + savedStays.length === 0 && (
                        <EmptyState title="Nothing saved yet">
                            <p>
                                <Link to={PATHS.explore}>Explore destinations</Link>
                            </p>
                        </EmptyState>
                    )}
                    <ul className="grid">
                        {savedDestinations.map((d) => (
                            <li key={d.slug}>
                                <DestinationCard destination={d} />
                            </li>
                        ))}
                    </ul>
                    {savedStays.length > 0 && (
                        <>
                            <h3>Favourite stays</h3>
                            <ul className="chips">
                                {savedStays.map((s) => (
                                    <li key={s.id}>
                                        <a className="chip" href={`/listings/${s.id}`}>
                                            {s.title}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </section>

                {recommended.length > 0 && (
                    <section className="panel wide" aria-labelledby="recommended">
                        <h2 id="recommended">Picked for you</h2>
                        <p className="muted small">Based on your travel preferences.</p>
                        <ul className="grid">
                            {recommended.map((d) => (
                                <li key={d.slug}>
                                    <DestinationCard destination={d} />
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                <section className="panel wide" aria-labelledby="activity">
                    <h2 id="activity">Recent activity</h2>
                    {activity.length === 0 ? (
                        <p className="muted">Bookings and reviews will show up here.</p>
                    ) : (
                        <ul className="timeline">
                            {activity.map((a) => (
                                <li key={a.id}>
                                    <span>{a.text}</span>
                                    <time className="muted small" dateTime={a.at}>
                                        {date(a.at)}
                                    </time>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </>
    );
}
