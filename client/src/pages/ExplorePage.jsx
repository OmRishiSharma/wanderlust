import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import SelectField from "../components/ui/SelectField.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import TextField from "../components/ui/TextField.jsx";
import DestinationCard from "../features/destinations/DestinationCard.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { MONTHS } from "../utils/format.js";

const SORTS = [
    ["popular", "Recommended"],
    ["cost_asc", "Daily cost: low to high"],
    ["cost_desc", "Daily cost: high to low"],
    ["name", "Name: A to Z"],
];

// Every filter lives in the URL, so a search can be bookmarked and the back button works.
export default function ExplorePage() {
    const [params, setParams] = useSearchParams();
    const q = params.get("q") || "";
    const tag = params.get("tag") || "";
    const month = params.get("month") || "";
    const sort = params.get("sort") || "popular";
    const query = new URLSearchParams([...params].filter(([key, value]) => value && ["q", "tag", "month", "sort"].includes(key)));
    const { data, error, loading, reload } = useFetch(`/destinations?${query}`);

    const [text, setText] = useState(q);
    const [seenQ, setSeenQ] = useState(q);
    if (q !== seenQ) {
        setSeenQ(q); // the URL changed (back button, link): follow it
        if (q !== text.trim()) setText(q);
    }

    function update(name, value) {
        setParams(
            (current) => {
                const next = new URLSearchParams(current);
                if (value) next.set(name, value);
                else next.delete(name);
                return next;
            },
            { replace: true }
        );
    }

    useEffect(() => {
        if (text.trim() === q) return undefined;
        const timer = setTimeout(() => update("q", text.trim()), 300);
        return () => clearTimeout(timer);
    });

    const results = data?.destinations || [];
    const filtered = q || tag || month;

    return (
        <div className="container page">
            <header>
                <p className="eyebrow">Explore</p>
                <h1>Find your next destination</h1>
            </header>

            <form className="filters panel" role="search" aria-label="Filter destinations" onSubmit={(e) => (e.preventDefault(), update("q", text.trim()))}>
                <TextField label="Search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Place, country or mood" maxLength={60} />
                <SelectField label="Good time to go" value={month} onChange={(e) => update("month", e.target.value)}>
                    <option value="">Any month</option>
                    {MONTHS.map((name, i) => (
                        <option key={name} value={i + 1}>
                            {name}
                        </option>
                    ))}
                </SelectField>
                <SelectField label="Sort by" value={sort} onChange={(e) => update("sort", e.target.value)}>
                    {SORTS.map(([value, label]) => (
                        <option key={value} value={value}>
                            {label}
                        </option>
                    ))}
                </SelectField>
            </form>

            {data && (
                <ul className="chips" aria-label="Categories">
                    {["", ...data.tags].map((t) => (
                        <li key={t || "all"}>
                            <button type="button" className="chip caps" aria-pressed={tag === t} onClick={() => update("tag", t)}>
                                {t || "all"}
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            <p className="muted" role="status">
                {data && !loading ? `${results.length} ${results.length === 1 ? "destination" : "destinations"}` : ""}
            </p>

            {error && <LoadError error={error} onRetry={reload} />}
            {loading && !data && <Skeleton count={6} label="Loading destinations" />}
            {data && !loading && results.length === 0 && (
                <EmptyState title="Nothing matches yet">
                    <p>Try a broader search or a different month.</p>
                    {filtered && (
                        <Button variant="ghost" onClick={() => (setText(""), setParams({}, { replace: true }))}>
                            Clear filters
                        </Button>
                    )}
                </EmptyState>
            )}
            <ul className="grid" aria-busy={loading}>
                {results.map((d) => (
                    <li key={d.slug}>
                        <DestinationCard destination={d} level="h2" />
                    </li>
                ))}
            </ul>
        </div>
    );
}
