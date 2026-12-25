import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Icon from "../components/ui/Icon.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import Modal from "../components/ui/Modal.jsx";
import Rating from "../components/ui/Rating.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { useToast } from "../components/ui/toastContext.js";
import { PATHS } from "../constants/paths.js";
import { useAuth } from "../features/auth/authContext.js";
import DestinationCard from "../features/destinations/DestinationCard.jsx";
import MapView from "../features/maps/MapView.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { api } from "../services/apiClient.js";
import { date, money, monthRanges, sized } from "../utils/format.js";

export default function DestinationPage() {
    const { slug } = useParams();
    const { data, error, loading, reload } = useFetch(`/destinations/${encodeURIComponent(slug)}`);

    if (error) {
        return (
            <div className="container page">
                <LoadError error={error} onRetry={reload} />
                <p>
                    <Link to={PATHS.explore}>Browse all destinations</Link>
                </p>
            </div>
        );
    }
    if (!data || loading) {
        return (
            <div className="container page">
                <Skeleton variant="block" count={3} label="Loading destination" />
            </div>
        );
    }
    return <Destination key={data.destination.slug} data={data} />;
}

function Destination({ data: { destination: d, stays, reviews, similar } }) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const notify = useToast();
    const [saved, setSaved] = useState(d.saved);
    const [busy, setBusy] = useState(false);
    const [photo, setPhoto] = useState(null);

    const photos = [
        { src: d.image, caption: `${d.name}, ${d.country}` },
        ...stays.filter((s) => s.image).map((s) => ({ src: s.image, caption: `Stay in ${d.country}: ${s.title}` })),
    ];

    async function toggleSave() {
        if (!user) return navigate(PATHS.login, { state: { from: pathname } });
        setBusy(true);
        try {
            const result = await api.post(`/destinations/${d.slug}/save`);
            setSaved(result.saved);
            notify(result.saved ? `${d.name} saved to your dashboard` : `${d.name} removed from saved places`);
        } catch (err) {
            notify(err.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <section className="hero hero-short" aria-labelledby="destination-name">
                <img src={sized(d.image, 1600)} alt="" fetchPriority="high" />
                <div className="container">
                    <p className="hero-kicker">
                        {d.country} · {d.region}
                    </p>
                    <h1 id="destination-name">{d.name}</h1>
                </div>
            </section>

            <div className="container page">
                <div className="facts panel">
                    <dl>
                        <div>
                            <dt>Daily cost (est.)</dt>
                            <dd>{money(d.avgDailyCost, d.currency)}</dd>
                        </div>
                        <div>
                            <dt>Best months</dt>
                            <dd>{monthRanges(d.bestMonths)}</dd>
                        </div>
                        <div>
                            <dt>Guest rating</dt>
                            <dd>
                                <Rating value={d.rating} count={d.reviewCount} />
                            </dd>
                        </div>
                    </dl>
                    <div className="actions">
                        <Button variant="ghost" onClick={toggleSave} busy={busy} aria-pressed={saved}>
                            <Icon name="heart" filled={saved} /> {saved ? "Saved" : "Save"}
                        </Button>
                        <Link className="btn btn-primary" to={`${PATHS.assistant}?prompt=${encodeURIComponent(`4 days in ${d.name}`)}`}>
                            <Icon name="spark" /> Plan this trip
                        </Link>
                    </div>
                </div>

                <section className="section" aria-labelledby="overview">
                    <h2 id="overview">Overview</h2>
                    <p className="lead">{d.description}</p>
                    <ul className="chips" aria-label="Good for">
                        {d.tags.map((t) => (
                            <li key={t}>
                                <Link className="chip caps" to={`${PATHS.explore}?tag=${t}`}>
                                    {t}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>

                <section className="section" aria-labelledby="gallery">
                    <h2 id="gallery">Gallery</h2>
                    <ul className="gallery">
                        {photos.map((p, i) => (
                            <li key={p.caption}>
                                <button type="button" className="media" onClick={() => setPhoto(i)} aria-label={`View photo: ${p.caption}`}>
                                    <img src={sized(p.src, i ? 480 : 960)} alt="" loading="lazy" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>

                <section className="section" aria-labelledby="attractions">
                    <h2 id="attractions">What to see</h2>
                    <div className="split">
                        <ol className="attractions">
                            {d.attractions.map((a) => (
                                <li key={a.name}>
                                    <h3>{a.name}</h3>
                                    <p className="muted">{a.note}</p>
                                </li>
                            ))}
                        </ol>
                        <div>
                            <MapView points={d.attractions} label={`Map of places to see in ${d.name}`} />
                            <p className="muted small">Marker positions are approximate.</p>
                        </div>
                    </div>
                </section>

                <section className="section" aria-labelledby="stays">
                    <h2 id="stays">Places to stay in {d.country}</h2>
                    {stays.length === 0 ? (
                        <EmptyState title="No stays listed here yet">
                            <p>
                                <a href="/listings">Browse all stays</a>
                            </p>
                        </EmptyState>
                    ) : (
                        <ul className="grid">
                            {stays.map((s) => (
                                <li key={s.id}>
                                    <article className="dest-card">
                                        <div className="media">
                                            <img src={sized(s.image, 480)} alt="" loading="lazy" />
                                        </div>
                                        <div className="body">
                                            <p className="eyebrow">{s.location}</p>
                                            <h3 className="dest-title">
                                                <a href={`/listings/${s.id}`}>{s.title}</a>
                                            </h3>
                                            <p className="meta">
                                                <span>
                                                    <strong>{money(s.price, s.currency)}</strong> <span className="muted">a night</span>
                                                </span>
                                                <Rating value={s.rating} />
                                            </p>
                                        </div>
                                    </article>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <section className="section" aria-labelledby="reviews">
                    <h2 id="reviews">What guests say</h2>
                    <p className="muted">Reviews of stays in {d.country}.</p>
                    {reviews.length === 0 ? (
                        <EmptyState title="No reviews yet">
                            <p>Reviews appear after a guest completes a stay.</p>
                        </EmptyState>
                    ) : (
                        <ul className="grid">
                            {reviews.map((r) => (
                                <li key={r.id} className="panel">
                                    <Rating value={r.rating} />
                                    <blockquote>{r.comment}</blockquote>
                                    <p className="muted small">
                                        {r.author} · {r.stay} · {date(r.createdAt)}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                {similar.length > 0 && (
                    <section className="section" aria-labelledby="similar">
                        <h2 id="similar">You might also like</h2>
                        <ul className="grid">
                            {similar.map((x) => (
                                <li key={x.slug}>
                                    <DestinationCard destination={x} />
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </div>

            <Modal open={photo !== null} title={photos[photo]?.caption} onClose={() => setPhoto(null)}>
                {photo !== null && (
                    <>
                        <img className="lightbox" src={sized(photos[photo].src, 1600)} alt={photos[photo].caption} />
                        {photos.length > 1 && (
                            <div className="actions center">
                                <Button variant="ghost" onClick={() => setPhoto((photo + photos.length - 1) % photos.length)}>
                                    <Icon name="back" /> Previous
                                </Button>
                                <Button variant="ghost" onClick={() => setPhoto((photo + 1) % photos.length)}>
                                    Next <Icon name="arrow" />
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </Modal>
        </>
    );
}
