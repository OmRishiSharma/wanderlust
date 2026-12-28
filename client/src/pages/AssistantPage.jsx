import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import Alert from "../components/ui/Alert.jsx";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Icon from "../components/ui/Icon.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import SelectField from "../components/ui/SelectField.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { useToast } from "../components/ui/toastContext.js";
import { tripPath } from "../constants/paths.js";
import Preview, { PREVIEW_TITLES } from "../features/ai-assistant/Preview.jsx";
import { SUGGESTIONS } from "../features/ai-assistant/suggestions.js";
import { useFetch } from "../hooks/useFetch.js";
import { api } from "../services/apiClient.js";

const TRIP_PROMPTS = ["Add more adventure to day 2", "What should I pack?", "Estimate the budget", "Make day 1 more relaxed"];
const GENERAL_PROMPTS = [...SUGGESTIONS, "Suggest a mountain destination", "Compare Kyoto and Jaipur"];

export default function AssistantPage() {
    const status = useFetch("/ai/status");
    const list = useFetch("/ai/conversations");
    const trips = useFetch("/trips");
    const error = status.error || list.error || trips.error;
    const ready = status.data && list.data && trips.data;

    return (
        <div className="container page assistant-page">
            <header>
                <p className="eyebrow">WanderAI</p>
                <h1>Plan a trip</h1>
            </header>
            {error && <LoadError error={error} onRetry={() => (status.reload(), list.reload(), trips.reload())} />}
            {!ready && !error && <Skeleton variant="block" count={2} label="Loading WanderAI" />}
            {ready && <Workspace status={status.data} initial={list.data.conversations} trips={trips.data.trips} />}
        </div>
    );
}

function Workspace({ status, initial, trips }) {
    const [params, setParams] = useSearchParams();
    const [conversations, setConversations] = useState(initial);
    const [chat, setChat] = useState(null); // the open conversation; null is a new one
    const [tripId, setTripId] = useState(() => trips.find((t) => t.id === params.get("trip"))?.id || "");
    const [draft, setDraft] = useState("");
    const [pending, setPending] = useState(null); // the text being answered
    const [error, setError] = useState(null);
    const [shown, setShown] = useState(null); // message id in the preview
    const [remaining, setRemaining] = useState(status.remaining);
    const navigate = useNavigate();
    const notify = useToast();
    const log = useRef(null);
    const asked = useRef(false);
    const previewPanel = useRef(null);

    const messages = chat?.messages || [];
    const preview = messages.find((m) => m.id === shown) || messages.findLast((m) => m.data);

    useEffect(() => {
        log.current?.scrollTo?.({ top: log.current.scrollHeight });
    }, [chat, pending]);

    // a new or newly picked plan is read from its top
    useEffect(() => {
        previewPanel.current?.querySelector(".preview-body")?.scrollTo?.({ top: 0 });
    }, [preview?.id]);

    function show(id) {
        setShown(id);
        // on narrow screens the preview sits below the chat
        if (window.matchMedia?.("(max-width: 63.99rem)").matches) previewPanel.current?.scrollIntoView({ block: "start" });
    }

    async function send(text) {
        const clean = text.trim();
        if (clean.length < 2 || pending) return;
        setPending(clean);
        setDraft("");
        setError(null);
        try {
            const current = chat || (await api.post("/ai/conversations")).conversation;
            if (!chat) setChat(current);
            const result = await api.post(`/ai/conversations/${current.id}/messages`, { text: clean, tripId });
            const { id, title, tripId: about } = result.conversation;
            setChat(result.conversation);
            setShown(null);
            setRemaining(result.remaining);
            setConversations((all) => [{ id, title, tripId: about }, ...all.filter((c) => c.id !== id)]);
        } catch (err) {
            setError(err.message);
            setDraft(clean); // nothing is lost
        } finally {
            setPending(null);
        }
    }

    // a prompt handed over from the home page is asked once
    useEffect(() => {
        const prompt = params.get("prompt");
        if (!prompt || asked.current) return;
        asked.current = true;
        setParams({}, { replace: true });
        send(prompt.slice(0, 1000));
    });

    function startNew() {
        setChat(null);
        setShown(null);
        setError(null);
        setTripId("");
    }

    async function open(id) {
        setError(null);
        try {
            const { conversation } = await api.get(`/ai/conversations/${id}`);
            setChat(conversation);
            setShown(null);
            setTripId(trips.some((t) => t.id === conversation.tripId) ? conversation.tripId : "");
        } catch (err) {
            setError(err.message);
        }
    }

    async function remove(id) {
        try {
            await api.delete(`/ai/conversations/${id}`);
            setConversations((all) => all.filter((c) => c.id !== id));
            if (chat?.id === id) startNew();
        } catch (err) {
            setError(err.message);
        }
    }

    const base = preview && `/ai/conversations/${chat.id}/messages/${preview.id}`;
    async function save(body) {
        const { trip } = await api.post(`${base}/save`, body);
        notify("Trip saved");
        navigate(tripPath(trip.id));
    }
    async function apply() {
        const { trip } = await api.post(`${base}/apply`);
        notify("Your trip is updated");
        navigate(tripPath(trip.id));
    }

    return (
        <>
            {!status.enabled && (
                <p className="notice-line">
                    Basic mode: no AI model is connected on this server, so answers come from the destination guide by fixed rules.
                </p>
            )}
            <div className="workspace">
                <aside className="panel history" aria-labelledby="history-title">
                    <h2 id="history-title">Conversations</h2>
                    <Button variant="ghost" onClick={startNew}>
                        <Icon name="plus" /> New conversation
                    </Button>
                    <ul>
                        {conversations.map((c) => (
                            <li key={c.id}>
                                <button type="button" className="history-item" aria-current={chat?.id === c.id ? "true" : undefined} onClick={() => open(c.id)}>
                                    {c.title}
                                </button>
                                <button type="button" className="icon-btn" aria-label={`Delete conversation ${c.title}`} onClick={() => remove(c.id)}>
                                    <Icon name="trash" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </aside>

                <section className="panel chat" aria-labelledby="chat-title">
                    <div className="chat-head">
                        <h2 id="chat-title">Chat</h2>
                        <SelectField label="Talk about a saved trip" value={tripId} onChange={(e) => setTripId(e.target.value)}>
                            <option value="">No particular trip</option>
                            {trips.map((t) => (
                                <option key={t.id} value={t.id}>
                                    {t.title}
                                </option>
                            ))}
                        </SelectField>
                    </div>
                    <div className="messages" role="log" aria-label="Conversation" tabIndex={0} ref={log}>
                        <ol>
                            {messages.length === 0 && !pending && (
                                <li className="message ai">Ask me where to go, for a day-by-day plan, a budget or a packing list. Choose a saved trip to change it.</li>
                            )}
                            {messages.map((m) => (
                                <li key={m.id} className={`message ${m.role === "user" ? "you" : "ai"}`}>
                                    <span className="sr-only">{m.role === "user" ? "You: " : "WanderAI: "}</span>
                                    {m.text}
                                    {m.data && (
                                        <button type="button" className="chip" aria-pressed={preview?.id === m.id} onClick={() => show(m.id)}>
                                            View {PREVIEW_TITLES[m.data.kind].toLowerCase()}
                                        </button>
                                    )}
                                </li>
                            ))}
                            {pending && (
                                <>
                                    <li className="message you">{pending}</li>
                                    <li className="message ai typing">
                                        <span className="sr-only">WanderAI is typing</span>
                                        <span aria-hidden="true" />
                                        <span aria-hidden="true" />
                                        <span aria-hidden="true" />
                                    </li>
                                </>
                            )}
                        </ol>
                    </div>
                    <Alert>{error}</Alert>
                    <ul className={`chips suggestions${messages.length === 0 && !pending ? " starter" : ""}`} aria-label="Suggestions">
                        {(tripId ? TRIP_PROMPTS : GENERAL_PROMPTS).map((s) => (
                            <li key={s}>
                                <button type="button" className="chip" onClick={() => send(s)} disabled={Boolean(pending)}>
                                    {s}
                                </button>
                            </li>
                        ))}
                    </ul>
                    <form className="composer" onSubmit={(e) => (e.preventDefault(), send(draft))}>
                        <label className="sr-only" htmlFor="prompt">
                            Message WanderAI
                        </label>
                        <input id="prompt" className="input" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} placeholder="4 days in Manali…" autoComplete="off" />
                        <Button type="submit" aria-label="Send" busy={Boolean(pending)}>
                            <Icon name="send" />
                        </Button>
                    </form>
                    {status.enabled && (
                        <p className="fine-print">
                            {remaining} of {status.dailyLimit} AI requests left today. Your messages and the chosen trip&apos;s plan (not your notes) are sent to Google Gemini. Check
                            important details yourself.
                        </p>
                    )}
                </section>

                <section className="panel preview" aria-labelledby="preview-title" ref={previewPanel}>
                    <h2 id="preview-title">{preview ? PREVIEW_TITLES[preview.data.kind] : "Itinerary preview"}</h2>
                    {/* focusable so the keyboard can scroll a long plan */}
                    <div className="preview-body" tabIndex={0} role="group" aria-labelledby="preview-title">
                        {preview ? (
                            <Preview message={preview} onSave={save} onApply={apply} onPick={send} />
                        ) : (
                            <EmptyState title="No plan yet">
                                <p>Plans, budgets and lists appear here.</p>
                            </EmptyState>
                        )}
                    </div>
                </section>
            </div>
        </>
    );
}
