import { useState } from "react";
import { Link, useParams } from "react-router";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Icon from "../components/ui/Icon.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import Modal from "../components/ui/Modal.jsx";
import Rating from "../components/ui/Rating.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { PATHS } from "../constants/paths.js";
import DestinationCard from "../features/destinations/DestinationCard.jsx";
import Expenses from "../features/destinations/Expenses.jsx";
import Reviews from "../features/destinations/Reviews.jsx";
import SightRating from "../features/destinations/SightRating.jsx";
import SaveButton from "../features/destinations/SaveButton.jsx";
import Converter from "../features/currency/Converter.jsx";
import MapView from "../features/maps/MapView.jsx";
import NearbySights from "../features/maps/NearbySights.jsx";
import Weather from "../features/weather/Weather.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { money, monthRanges, sized } from "../utils/format.js";

export default function DestinationPage() {
    const { slug } = useParams();
    const { data, error, reload } = useFetch(`/destinations/${encodeURIComponent(slug)}`);

    if (error) {
        return (
            <div className="container page">
                <LoadError as="h1" error={error} onRetry={reload} />
                <p>
                    <Link to={PATHS.explore}>Browse all destinations</Link>
                </p>
            </div>
        );
    }
    // Keep the page on screen while it refreshes after a review.
    if (!data || data.destination.slug !== slug) {
        return (
            <div className="container page">
                <Skeleton variant="block" count={3} label="Loading destination" />
            </div>
        );
    }
    return <Destination key={slug} data={data} onChange={reload} />;
}

function Destination({ data: { destination: d, stays, reviews, reviewed, similar }, onChange }) {
    const [photo, setPhoto] = useState(null);
    const [mapShows, setMapShows] = useState("attractions");
    const [found, setFound] = useState([]); // nearby search results on the map

    const photos = [
        ...d.images.map((src, i) => ({ src, caption: i ? `${d.name}, photo ${i + 1}` : `${d.name}, ${d.country}` })),
        ...stays.filter((s) => s.image).map((s) => ({ src: s.image, caption: `Stay in ${d.country}: ${s.title}` })),
    ].slice(0, 5);

    return (
        <>
            <section className="hero hero-short" aria-labelledby="destination-name">
                <img src={sized(d.image, 1600)} alt="" fetchPriority="high" />
                <div className="container">
                    <p className="hero-kicker">
                        {[...new Set([d.city !== d.name && d.city, d.country, d.region])].filter(Boolean).join(" · ")}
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
                            <dt>Traveller rating</dt>
                            <dd>
                                <Rating value={d.rating} count={d.reviewCount} />
                            </dd>
                        </div>
                    </dl>
                    <div className="actions">
                        <SaveButton destination={d} />
                        <Link className="btn btn-ghost" to={`${PATHS.newTrip}?destination=${d.slug}`}>
                            Create a trip
                        </Link>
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
                    {d.credits?.length > 0 && (
                        <p className="muted small">
                            Photo:{" "}
                            {d.credits.map((c) => (
                                <a key={c.url} href={c.url} target="_blank" rel="noreferrer">
                                    {c.text}
                                </a>
                            ))}
                        </p>
                    )}
                </section>

                {d.travelTips.length > 0 && (
                    <section className="section" aria-labelledby="tips">
                        <h2 id="tips">Travel tips</h2>
                        <ul className="tips">
                            {d.travelTips.map((tip) => (
                                <li key={tip}>{tip}</li>
                            ))}
                        </ul>
                    </section>
                )}

                <section className="section" aria-labelledby="costs">
                    <h2 id="costs">Estimated expenses</h2>
                    <Expenses expenses={d.expenses} total={d.avgDailyCost} currency={d.currency} />
                </section>

                <section className="section" aria-labelledby="attractions">
                    <h2 id="attractions">What to see</h2>
                    <div className="split">
                        <ol className="attractions">
                            {d.attractions.map((a) => (
                                <li key={a.name}>
                                    <h3>{a.name}</h3>
                                    <p className="muted">{a.note}</p>
                                    <SightRating slug={d.slug} sight={a} />
                                </li>
                            ))}
                        </ol>
                        <div>
                            <ul className="chips" aria-label="Show on the map">
                                {["attractions", "nearby"].map((key) => (
                                    <li key={key}>
                                        <button type="button" className="chip" aria-pressed={mapShows === key} onClick={() => setMapShows(key)}>
                                            {key === "nearby" ? "Nearby places" : "Attractions"}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <MapView points={mapShows === "nearby" ? d.nearby : d.attractions} found={found} label={`Map of ${mapShows} around ${d.name}`} />
                            <p className="muted small">Marker positions are approximate.</p>
                            {d.coordinates && <NearbySights centres={[{ name: d.name, coordinates: d.coordinates }, ...d.attractions.filter((a) => a.coordinates)]} onFound={setFound} />}
                        </div>
                    </div>
                </section>

                {d.coordinates && (
                    <section className="section" aria-labelledby="weather">
                        <h2 id="weather">Weather</h2>
                        <Weather coordinates={d.coordinates} />
                    </section>
                )}

                <section className="section" aria-labelledby="money">
                    <h2 id="money">Currency</h2>
                    <Converter
                        key={d.slug}
                        amount={d.avgDailyCost}
                        from={d.currency}
                        to={d.localCurrency && d.localCurrency !== d.currency ? d.localCurrency : d.currency === "USD" ? "EUR" : "USD"}
                        amountLabel="Daily cost per person"
                    />
                </section>

                {d.nearby.length > 0 && (
                    <section className="section" aria-labelledby="nearby">
                        <h2 id="nearby">Nearby places</h2>
                        <ul className="grid">
                            {d.nearby.map((n) => (
                                <li key={n.name} className="panel">
                                    <h3>{n.name}</h3>
                                    <p>{n.note}</p>
                                    {n.distanceKm !== null && <p className="muted small">About {n.distanceKm} km away in a straight line</p>}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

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

                <Reviews slug={d.slug} name={d.name} reviews={reviews} reviewed={reviewed} onChange={onChange} />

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
