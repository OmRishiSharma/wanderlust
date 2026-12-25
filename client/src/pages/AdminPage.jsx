import { useState } from "react";
import Button from "../components/ui/Button.jsx";
import AdminDestinations from "../features/admin/AdminDestinations.jsx";
import AdminList from "../features/admin/AdminList.jsx";
import AiUsage from "../features/admin/AiUsage.jsx";
import Reports from "../features/admin/Reports.jsx";
import Vitals from "../features/admin/Vitals.jsx";
import { useAuth } from "../features/auth/authContext.js";
import { useFetch } from "../hooks/useFetch.js";
import { api } from "../services/apiClient.js";
import { date } from "../utils/format.js";

const TABS = ["users", "destinations", "stays", "reviews", "place-reviews", "reports", "ai-usage", "performance"];
const LABELS = { reviews: "Stay reviews", "place-reviews": "Destination reviews", "ai-usage": "AI usage" };
const title = (s) => LABELS[s] || s[0].toUpperCase() + s.slice(1);

export default function AdminPage() {
    const { user: me } = useAuth();
    const [tab, setTab] = useState("users");
    const { data: stats } = useFetch("/admin/stats");

    const userRow = (u, run) => (
        <>
            <span>
                <strong>{u.username}</strong> <span className="muted">{u.email}</span>
                <br />
                <span className="muted small">Joined {date(u.createdAt)}</span> {u.role === "admin" && <span className="badge">Admin</span>}{" "}
                {u.suspended && <span className="badge badge-warn">Suspended</span>}
            </span>
            {u.id !== me.id && (
                <span className="actions">
                    <Button variant="ghost" onClick={() => run(() => api.patch(`/admin/users/${u.id}`, { role: u.role === "admin" ? "user" : "admin" }), "Role updated")}>
                        {u.role === "admin" ? "Remove admin" : "Make admin"}
                    </Button>
                    <Button variant="ghost" onClick={() => run(() => api.patch(`/admin/users/${u.id}`, { suspended: !u.suspended }), u.suspended ? "Account restored" : "Account suspended")}>
                        {u.suspended ? "Restore" : "Suspend"}
                    </Button>
                </span>
            )}
        </>
    );

    return (
        <div className="container page">
            <header>
                <p className="eyebrow">Administration</p>
                <h1>Manage Wanderlust</h1>
            </header>
            {stats && (
                <dl className="stats">
                    {["users", "destinations", "stays", "reviews", "bookings"].map((key) => (
                        <div className="panel" key={key}>
                            <dt>{title(key)}</dt>
                            <dd>{stats[key]}</dd>
                        </div>
                    ))}
                </dl>
            )}
            <ul className="chips" aria-label="Section">
                {TABS.map((t) => (
                    <li key={t}>
                        <button type="button" className="chip" aria-pressed={tab === t} onClick={() => setTab(t)}>
                            {title(t)}
                        </button>
                    </li>
                ))}
            </ul>
            <section className="panel" aria-label={title(tab)}>
                {tab === "users" && <AdminList key="users" resource="users" searchable nameOf={(u) => u.username} row={userRow} canDelete={(u) => u.id !== me.id} />}
                {tab === "destinations" && <AdminDestinations />}
                {tab === "ai-usage" && <AiUsage />}
                {tab === "reports" && <Reports />}
                {tab === "performance" && <Vitals />}
                {tab === "stays" && (
                    <AdminList
                        key="stays"
                        resource="stays"
                        searchable
                        nameOf={(s) => s.title}
                        row={(s) => (
                            <span>
                                <a href={`/listings/${s.id}`}>{s.title}</a>
                                <br />
                                <span className="muted small">
                                    {s.location} · host {s.host} · {s.reviewCount} reviews
                                </span>
                            </span>
                        )}
                    />
                )}
                {tab === "reviews" && (
                    <AdminList
                        key="reviews"
                        resource="reviews"
                        nameOf={(r) => `the review by ${r.author}`}
                        row={(r) => (
                            <span>
                                {r.comment}
                                <br />
                                <span className="muted small">
                                    {r.rating}/5 · {r.author} · {r.stay}
                                </span>
                            </span>
                        )}
                    />
                )}
                {tab === "place-reviews" && (
                    <AdminList
                        key="place-reviews"
                        resource="place-reviews"
                        nameOf={(r) => `the review by ${r.author}`}
                        row={(r) => (
                            <span>
                                {r.comment}
                                <br />
                                <span className="muted small">
                                    {r.rating}/5 · {r.author} · {r.place}
                                </span>
                            </span>
                        )}
                    />
                )}
            </section>
        </div>
    );
}
