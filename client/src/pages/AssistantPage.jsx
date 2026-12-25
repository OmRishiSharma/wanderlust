import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Icon from "../components/ui/Icon.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import SelectField from "../components/ui/SelectField.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { destinationPath } from "../constants/paths.js";
import { useAuth } from "../features/auth/authContext.js";
import { buildPlan, MAX_DAYS, PACES, parsePrompt, SUGGESTIONS } from "../features/ai-assistant/planner.js";
import MapView from "../features/maps/MapView.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { money, monthRanges } from "../utils/format.js";

const HELLO = "Tell me where and for how long, for example “4 relaxed days in Kyoto”. I am a preview: I arrange listed highlights into days, I don't chat freely yet.";

// Applies what a message asked for to the trip context and words the reply.
function answer(text, context, destinations) {
    const asked = parsePrompt(text, destinations);
    const next = { slug: asked.slug || context.slug, days: asked.days || context.days, pace: asked.pace || context.pace };
    const place = destinations.find((d) => d.slug === next.slug);
    let reply;
    if (!asked.slug && !asked.days && !asked.pace) {
        reply = `I can only change the place, number of days and pace for now. Places I know: ${destinations.map((d) => d.name).join(", ")}.`;
    } else if (!place) {
        reply = `Which place? Pick one of: ${destinations.map((d) => d.name).join(", ")}.`;
    } else {
        reply = `Here is a ${next.days}-day ${next.pace} outline for ${place.name}.`;
    }
    return { next, reply };
}

export default function AssistantPage() {
    const [params] = useSearchParams();
    const { data, error, reload } = useFetch("/destinations?limit=200");
    const { user } = useAuth();
    const profile = useFetch(user ? "/account/profile" : null);
    const ready = data && !profile.loading; // a signed-in traveller's usual pace is the starting one

    return (
        <div className="container page assistant-page">
            <header>
                <p className="eyebrow">WanderAI · preview</p>
                <h1>Plan a trip</h1>
            </header>
            {error && <LoadError error={error} onRetry={reload} />}
            {!ready && !error && <Skeleton variant="block" count={2} label="Loading the planner" />}
            {ready && (
                <Workspace destinations={data.destinations} prompt={(params.get("prompt") || "").slice(0, 200)} pace={profile.data?.profile.preferences.pace} />
            )}
        </div>
    );
}

function Workspace({ destinations, prompt, pace }) {
    const [start] = useState(() => {
        const empty = { slug: null, days: 3, pace: pace || "balanced" };
        const hello = [{ from: "ai", text: HELLO }];
        if (!prompt) return { context: empty, messages: hello };
        const { next, reply } = answer(prompt, empty, destinations);
        return { context: next, messages: [...hello, { from: "you", text: prompt }, { from: "ai", text: reply }] };
    });
    const [context, setContext] = useState(start.context);
    const [messages, setMessages] = useState(start.messages);
    const [draft, setDraft] = useState("");
    const [day, setDay] = useState(1);

    const { data, error, loading, reload } = useFetch(context.slug ? `/destinations/${context.slug}` : null);
    const place = data?.destination.slug === context.slug ? data.destination : null;
    const plan = useMemo(() => (place ? buildPlan(place.attractions, context.days, context.pace) : []), [place, context.days, context.pace]);
    const current = plan[Math.min(day, plan.length) - 1];
    const stops = useMemo(() => current?.stops || [], [current]);

    function change(patch) {
        setContext((c) => ({ ...c, ...patch }));
        setDay(1);
    }

    function send(text) {
        const clean = text.trim();
        if (!clean) return;
        const { next, reply } = answer(clean, context, destinations);
        change(next);
        setMessages((list) => [...list, { from: "you", text: clean }, { from: "ai", text: reply }]);
        setDraft("");
    }

    return (
        <div className="workspace">
            <section className="panel chat" aria-labelledby="chat-title">
                <h2 id="chat-title">Chat</h2>
                <div className="messages" role="log" aria-label="Conversation" tabIndex={0}>
                    <ol>
                    {messages.map((m, i) => (
                        <li key={i} className={`message ${m.from}`}>
                            <span className="sr-only">{m.from === "you" ? "You: " : "WanderAI: "}</span>
                            {m.text}
                        </li>
                    ))}
                    </ol>
                </div>
                <ul className="chips" aria-label="Suggestions">
                    {SUGGESTIONS.map((s) => (
                        <li key={s}>
                            <button type="button" className="chip" onClick={() => send(s)}>
                                {s}
                            </button>
                        </li>
                    ))}
                </ul>
                <form className="composer" onSubmit={(e) => (e.preventDefault(), send(draft))}>
                    <label className="sr-only" htmlFor="prompt">
                        Message WanderAI
                    </label>
                    <input id="prompt" className="input" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} placeholder="4 days in Rome…" autoComplete="off" />
                    <Button type="submit" aria-label="Send">
                        <Icon name="send" />
                    </Button>
                </form>
            </section>

            <section className="panel" aria-labelledby="plan-title">
                <h2 id="plan-title">Itinerary preview</h2>
                {!context.slug && (
                    <EmptyState title="No plan yet">
                        <p>Choose a destination or send a message to see your days here.</p>
                    </EmptyState>
                )}
                {error && <LoadError error={error} onRetry={reload} />}
                {loading && !place && <Skeleton variant="block" label="Building the outline" />}
                {place && (
                    <>
                        <ul className="chips" aria-label="Days">
                            {plan.map((p) => (
                                <li key={p.day}>
                                    <button type="button" className="chip" aria-pressed={p.day === current.day} onClick={() => setDay(p.day)}>
                                        Day {p.day}
                                    </button>
                                </li>
                            ))}
                        </ul>
                        {stops.length ? (
                            <ol className="attractions">
                                {stops.map((s) => (
                                    <li key={s.name}>
                                        <h3>{s.name}</h3>
                                        <p className="muted">{s.note}</p>
                                    </li>
                                ))}
                            </ol>
                        ) : (
                            <EmptyState title="Free day">
                                <p>All listed highlights are already planned. Leave room to wander.</p>
                            </EmptyState>
                        )}
                        <MapView points={stops.length ? stops : place.attractions} label={`Map of day ${current.day} in ${place.name}`} />
                    </>
                )}
            </section>

            <aside className="panel" aria-labelledby="context-title">
                <h2 id="context-title">Trip context</h2>
                <SelectField label="Destination" value={context.slug || ""} onChange={(e) => change({ slug: e.target.value || null })}>
                    <option value="">Choose…</option>
                    {destinations.map((d) => (
                        <option key={d.slug} value={d.slug}>
                            {d.name}
                        </option>
                    ))}
                </SelectField>
                <SelectField label="Days" value={context.days} onChange={(e) => change({ days: Number(e.target.value) })}>
                    {Array.from({ length: MAX_DAYS }, (_, i) => (
                        <option key={i + 1} value={i + 1}>
                            {i + 1}
                        </option>
                    ))}
                </SelectField>
                <SelectField label="Pace" value={context.pace} onChange={(e) => change({ pace: e.target.value })}>
                    {Object.entries(PACES).map(([pace, n]) => (
                        <option key={pace} value={pace}>
                            {pace[0].toUpperCase() + pace.slice(1)} (up to {n} a day)
                        </option>
                    ))}
                </SelectField>
                {place && (
                    <>
                        <dl className="context-facts">
                            <dt>Rough budget, one traveller</dt>
                            <dd className="big">{money(place.avgDailyCost * context.days, place.currency)}</dd>
                            <dd className="muted small">
                                {money(place.avgDailyCost, place.currency)} a day × {context.days}. An estimate, without flights.
                            </dd>
                            <dt>Best months</dt>
                            <dd>{monthRanges(place.bestMonths)}</dd>
                        </dl>
                        <Link to={destinationPath(place.slug)}>Read the {place.name} guide</Link>
                    </>
                )}
            </aside>
        </div>
    );
}
