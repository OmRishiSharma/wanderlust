import { Link, useNavigate } from "react-router";
import Button from "../components/ui/Button.jsx";
import Icon from "../components/ui/Icon.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import SelectField from "../components/ui/SelectField.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import SearchBox from "../features/destinations/SearchBox.jsx";
import { useState } from "react";
import { destinationPath, PATHS } from "../constants/paths.js";
import { SUGGESTIONS } from "../features/ai-assistant/planner.js";
import DestinationCard from "../features/destinations/DestinationCard.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { MONTHS, sized } from "../utils/format.js";

const HERO = "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1";
const heroAt = (w) => `${sized(HERO, w)}&q=65`;

export default function HomePage() {
    const navigate = useNavigate();
    const { data, error, loading, reload } = useFetch("/destinations?limit=200");
    const all = data?.destinations || [];
    const [where, setWhere] = useState("");

    // One photo per mood, without showing the same place twice.
    const covers = new Map();
    for (const tag of data?.tags || []) {
        const free = all.find((d) => d.tags.includes(tag) && ![...covers.values()].includes(d.image));
        covers.set(tag, (free || all.find((d) => d.tags.includes(tag)))?.image);
    }

    function search(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const query = new URLSearchParams([...form].filter(([, value]) => value));
        navigate(`${PATHS.explore}?${query}`);
    }

    return (
        <>
            <section className="hero" aria-labelledby="hero-title">
                <img src={heroAt(1600)} srcSet={`${heroAt(800)} 800w, ${heroAt(1600)} 1600w, ${heroAt(2400)} 2400w`} sizes="100vw" alt="" fetchPriority="high" />
                <div className="container">
                    <p className="hero-kicker">Discover, plan, go</p>
                    <h1 id="hero-title">Go somewhere that stays with you</h1>
                    <p>Honest guides, real guest reviews and a plan you can actually follow.</p>
                </div>
            </section>

            <form className="search-bar container panel" role="search" aria-label="Find a destination" onSubmit={search}>
                <SearchBox
                    label="Where to?"
                    name="q"
                    placeholder="Kyoto, Italy, beach…"
                    value={where}
                    onChange={setWhere}
                    onPick={(o) => navigate(o.slug ? destinationPath(o.slug) : `${PATHS.explore}?country=${encodeURIComponent(o.label)}`)}
                />
                <SelectField label="When?" name="month" defaultValue="">
                    <option value="">Any month</option>
                    {MONTHS.map((month, i) => (
                        <option key={month} value={i + 1}>
                            {month}
                        </option>
                    ))}
                </SelectField>
                <SelectField label="What for?" name="tag" defaultValue="">
                    <option value="">Anything</option>
                    {data?.tags.map((tag) => (
                        <option key={tag} value={tag}>
                            {tag[0].toUpperCase() + tag.slice(1)}
                        </option>
                    ))}
                </SelectField>
                <Button type="submit">
                    <Icon name="search" /> Search
                </Button>
            </form>

            <div className="container">
                <section className="section" aria-labelledby="trending">
                    <div className="section-head">
                        <div>
                            <p className="eyebrow">Trending places</p>
                            <h2 id="trending">Worth the journey</h2>
                        </div>
                        <Link to={PATHS.explore}>
                            See all destinations <Icon name="arrow" />
                        </Link>
                    </div>
                    {error && <LoadError error={error} onRetry={reload} />}
                    {loading && !data && <Skeleton count={4} label="Loading destinations" />}
                    <ul className="grid">
                        {all.slice(0, 8).map((d) => (
                            <li key={d.slug}>
                                <DestinationCard destination={d} />
                            </li>
                        ))}
                    </ul>
                </section>

                {data && (
                    <section className="section" aria-labelledby="categories">
                        <p className="eyebrow">Browse by mood</p>
                        <h2 id="categories">What kind of trip?</h2>
                        <ul className="categories">
                            {data.tags.map((tag) => {
                                const cover = covers.get(tag);
                                return (
                                    <li key={tag}>
                                        <Link className="category" to={`${PATHS.explore}?tag=${tag}`}>
                                            {cover && <img src={sized(cover, 360)} alt="" loading="lazy" />}
                                            <span>{tag}</span>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}

                <section className="section ai-intro" aria-labelledby="ai-title">
                    <div>
                        <p className="eyebrow">WanderAI · preview</p>
                        <h2 id="ai-title">Say where and how long. Get a day-by-day outline.</h2>
                        <p>
                            Today it arranges each destination&rsquo;s highlights into days and maps them, with a rough budget. Conversational
                            planning is coming.
                        </p>
                        <Link className="btn btn-light" to={PATHS.assistant}>
                            <Icon name="spark" /> Open WanderAI
                        </Link>
                    </div>
                    <ul aria-label="Try one of these">
                        {SUGGESTIONS.map((prompt) => (
                            <li key={prompt}>
                                <Link to={`${PATHS.assistant}?prompt=${encodeURIComponent(prompt)}`}>
                                    {prompt} <Icon name="arrow" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </>
    );
}
