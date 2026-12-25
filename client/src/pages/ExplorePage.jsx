import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import SelectField from "../components/ui/SelectField.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { destinationPath } from "../constants/paths.js";
import DestinationCard from "../features/destinations/DestinationCard.jsx";
import SearchBox from "../features/destinations/SearchBox.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { MONTHS } from "../utils/format.js";

// the map library is only downloaded when the map view is opened
const MapView = lazy(() => import("../features/maps/MapView.jsx"));

const SORTS = [
    ["popular", "Recommended"],
    ["rating", "Highest rated"],
    ["cost_asc", "Daily cost: low to high"],
    ["cost_desc", "Daily cost: high to low"],
    ["name", "Name: A to Z"],
    ["newest", "Newest"],
];
const SEASONS = [
    ["dec-feb", "December to February"],
    ["mar-may", "March to May"],
    ["jun-aug", "June to August"],
    ["sep-nov", "September to November"],
];
const BUDGETS = [5000, 10000, 15000, 25000];
const FILTERS = ["q", "tag", "country", "month", "season", "maxCost", "minRating"];

// Every filter lives in the URL, so a search can be bookmarked and the back button works.
export default function ExplorePage() {
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const value = (name) => params.get(name) || "";
    const q = value("q");
    const tag = value("tag");
    const sort = value("sort") || "popular";
    const query = new URLSearchParams([...params].filter(([key, v]) => v && [...FILTERS, "sort", "page"].includes(key)));
    const { data, error, loading, reload } = useFetch(`/destinations?${query}`);
    const asMap = value("view") === "map";
    // the map shows every match, not one page of them
    const everything = new URLSearchParams(query);
    everything.delete("page");
    everything.set("limit", "200");
    const all = useFetch(asMap ? `/destinations?${everything}` : null);
    const markers = useMemo(
        () =>
            (all.data?.destinations || [])
                .filter((d) => d.coordinates)
                .map((d) => ({ name: `${d.name}, ${d.country}`, coordinates: d.coordinates, href: `/app${destinationPath(d.slug)}`, linkText: "Open guide" })),
        [all.data]
    );

    const [text, setText] = useState(q);
    const [seenQ, setSeenQ] = useState(q);
    if (q !== seenQ) {
        setSeenQ(q); // the URL changed (back button, link): follow it
        if (q !== text.trim()) setText(q);
    }

    // Changing any filter goes back to the first page.
    function update(changes) {
        setParams(
            (current) => {
                const next = new URLSearchParams(current);
                if (!("page" in changes)) next.delete("page");
                for (const [name, v] of Object.entries(changes)) {
                    if (v) next.set(name, v);
                    else next.delete(name);
                }
                return next;
            },
            { replace: true }
        );
    }

    useEffect(() => {
        if (text.trim() === q) return undefined;
        const timer = setTimeout(() => update({ q: text.trim() }), 300);
        return () => clearTimeout(timer);
    });

    function goTo(page) {
        update({ page: page > 1 ? String(page) : "" });
        document.getElementById("results")?.scrollIntoView?.();
    }

    const results = data?.destinations || [];
    const filtered = FILTERS.some(value);
    const clear = () => (setText(""), setParams({ ...(sort !== "popular" && { sort }), ...(asMap && { view: "map" }) }, { replace: true }));
    const when = value("month") ? `m:${value("month")}` : value("season") ? `s:${value("season")}` : "";

    const select = (name, label, options, anyLabel) => (
        <SelectField label={label} value={value(name)} onChange={(e) => update({ [name]: e.target.value })}>
            <option value="">{anyLabel}</option>
            {options.map(([v, text_]) => (
                <option key={v} value={v}>
                    {text_}
                </option>
            ))}
        </SelectField>
    );

    return (
        <div className="container page">
            <header>
                <p className="eyebrow">Explore</p>
                <h1>Find your next destination</h1>
            </header>

            <form className="filters panel" role="search" aria-label="Filter destinations" onSubmit={(e) => (e.preventDefault(), update({ q: text.trim() }))}>
                <SearchBox
                    label="Search"
                    placeholder="Place, country or sight"
                    value={text}
                    onChange={setText}
                    onPick={(o) => (o.slug ? navigate(destinationPath(o.slug)) : (setText(""), update({ q: "", country: o.label })))}
                />
                {select("country", "Country", (data?.countries || []).map((c) => [c, c]), "All countries")}
                {select("maxCost", "Daily budget", BUDGETS.map((n) => [String(n), `Up to ₹${n.toLocaleString("en-IN")}`]), "Any budget")}
                {select("minRating", "Rating", [["3", "3 stars and up"], ["4", "4 stars and up"], ["4.5", "4.5 stars and up"]], "Any rating")}
                <SelectField
                    label="Good time to go"
                    value={when}
                    onChange={(e) => {
                        const [kind, v] = e.target.value.split(":");
                        update({ month: kind === "m" ? v : "", season: kind === "s" ? v : "" });
                    }}
                >
                    <option value="">Any time</option>
                    <optgroup label="Season">
                        {SEASONS.map(([v, label]) => (
                            <option key={v} value={`s:${v}`}>
                                {label}
                            </option>
                        ))}
                    </optgroup>
                    <optgroup label="Month">
                        {MONTHS.map((name, i) => (
                            <option key={name} value={`m:${i + 1}`}>
                                {name}
                            </option>
                        ))}
                    </optgroup>
                </SelectField>
                <SelectField label="Sort by" value={sort} onChange={(e) => update({ sort: e.target.value === "popular" ? "" : e.target.value })}>
                    {SORTS.map(([v, label]) => (
                        <option key={v} value={v}>
                            {label}
                        </option>
                    ))}
                </SelectField>
            </form>

            {data && (
                <ul className="chips" aria-label="Categories">
                    {["", ...data.tags].map((t) => (
                        <li key={t || "all"}>
                            <button type="button" className="chip caps" aria-pressed={tag === t} onClick={() => update({ tag: t })}>
                                {t || "all"}
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            <div className="results-bar" id="results">
                <p className="muted" role="status">
                    {data && !loading ? `${data.total} ${data.total === 1 ? "destination" : "destinations"}` : ""}
                </p>
                <ul className="chips" aria-label="View">
                    {[["", "List"], ["map", "Map"]].map(([v, label]) => (
                        <li key={label}>
                            <button type="button" className="chip" aria-pressed={asMap === Boolean(v)} onClick={() => update({ view: v, page: value("page") })}>
                                {label}
                            </button>
                        </li>
                    ))}
                </ul>
                {filtered && (
                    <Button variant="ghost" onClick={clear}>
                        Clear filters
                    </Button>
                )}
            </div>

            {error && <LoadError error={error} onRetry={reload} />}
            {loading && !data && <Skeleton count={6} label="Loading destinations" />}
            {data && !loading && results.length === 0 && (
                <EmptyState title="Nothing matches yet">
                    <p>Try a broader search, a bigger budget or a different time of year.</p>
                </EmptyState>
            )}
            {asMap && all.error && <LoadError error={all.error} onRetry={all.reload} />}
            {asMap && (
                <Suspense fallback={<Skeleton variant="block" count={1} label="Loading map" />}>
                    <MapView points={markers} label="Map of destinations" />
                </Suspense>
            )}
            <ul className="grid" aria-busy={loading} hidden={asMap}>
                {results.map((d) => (
                    <li key={d.slug}>
                        <DestinationCard destination={d} level="h2" />
                    </li>
                ))}
            </ul>

            {!asMap && data && data.pages > 1 && (
                <nav className="actions center pager" aria-label="Pages">
                    <Button variant="ghost" disabled={data.page <= 1} onClick={() => goTo(data.page - 1)}>
                        Previous
                    </Button>
                    <span>
                        Page {data.page} of {data.pages}
                    </span>
                    <Button variant="ghost" disabled={data.page >= data.pages} onClick={() => goTo(data.page + 1)}>
                        Next
                    </Button>
                </nav>
            )}
        </div>
    );
}
