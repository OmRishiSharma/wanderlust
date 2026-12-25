import { useState } from "react";
import { Link } from "react-router";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { travellerPath } from "../../constants/paths.js";
import { api } from "../../services/apiClient.js";
import VoteButton from "./VoteButton.jsx";

const ROLES = { owner: "Owner", editor: "Can edit", viewer: "Can view" };

// Who is on the trip, and places they suggest. `data` is GET /trips/:id/members.
export default function CollabPanel({ tripId, data, onData, onVote, onLeft, onError }) {
    const base = `/trips/${tripId}`;
    const owner = data.role === "owner";
    const [removing, setRemoving] = useState(null);

    const run = async (request) => {
        try {
            const next = await request();
            if (next.left) onLeft();
            else onData(next);
        } catch (err) {
            onError(err.message);
        }
    };
    const invite = useSubmit(async ({ username, role }) => onData(await api.post(`${base}/invitations`, { username, role })));
    const [idea, setIdea] = useState({ text: "", note: "" });
    const suggest = useSubmit(async () => {
        onData(await api.post(`${base}/suggestions`, idea));
        setIdea({ text: "", note: "" });
    });

    return (
        <>
            <section className="panel no-print" aria-labelledby="people-title">
                <h2 id="people-title">Travelling together</h2>
                <ul className="members" aria-label="People on this trip">
                    {data.members.map((m) => (
                        <li key={m.id}>
                            <span>
                                <Link to={travellerPath(m.username)}>{m.name}</Link>
                                {m.id === data.me && <span className="muted"> (you)</span>}
                            </span>
                            {owner && m.role !== "owner" ? (
                                <span className="member-actions">
                                    <SelectField label={`Role of ${m.name}`} value={m.role} onChange={(e) => run(() => api.patch(`${base}/members/${m.id}`, { role: e.target.value }))}>
                                        <option value="viewer">{ROLES.viewer}</option>
                                        <option value="editor">{ROLES.editor}</option>
                                    </SelectField>
                                    <button type="button" className="btn btn-ghost btn-small" onClick={() => setRemoving(m)} aria-label={`Remove ${m.name}`}>
                                        Remove
                                    </button>
                                </span>
                            ) : (
                                <span className="muted small">{ROLES[m.role]}</span>
                            )}
                        </li>
                    ))}
                    {data.invitations.map((i) => (
                        <li key={i.id}>
                            <span>
                                {i.username} <span className="muted small">invited, not yet joined</span>
                            </span>
                            <button type="button" className="btn btn-ghost btn-small" onClick={() => run(() => api.delete(`${base}/invitations/${i.id}`))} aria-label={`Cancel the invitation to ${i.username}`}>
                                Cancel
                            </button>
                        </li>
                    ))}
                </ul>
                {owner ? (
                    <form
                        onSubmit={(e) => {
                            const form = e.currentTarget;
                            invite.submit(e).then(() => form.reset());
                        }}
                    >
                        <Alert>{invite.error}</Alert>
                        <div className="inline-controls">
                            <TextField label="Invite by username" name="username" required minLength={3} maxLength={30} autoComplete="off" />
                            <SelectField label="They can" name="role" defaultValue="editor">
                                <option value="editor">Edit the plan and expenses</option>
                                <option value="viewer">View, suggest and vote</option>
                            </SelectField>
                            <Button type="submit" variant="ghost" busy={invite.busy}>
                                Invite
                            </Button>
                        </div>
                        <p className="muted small">People you invite see everything on this trip, including notes, costs, expenses and receipts.</p>
                    </form>
                ) : (
                    <Button variant="ghost" onClick={() => setRemoving(data.members.find((m) => m.id === data.me))}>
                        Leave this trip
                    </Button>
                )}
            </section>

            <section className="panel no-print" aria-labelledby="ideas-title">
                <h2 id="ideas-title">Suggested places</h2>
                {data.suggestions.length === 0 && <p className="muted">Nothing suggested yet.</p>}
                <ul className="members" aria-label="Suggestions">
                    {data.suggestions.map((s) => (
                        <li key={s.id}>
                            <span>
                                <strong>{s.text}</strong> <span className="muted small">by {s.by}</span>
                                {s.note && <span className="block small">{s.note}</span>}
                            </span>
                            <span className="member-actions">
                                <VoteButton label={s.text} count={s.count} voted={s.voted} onToggle={(on) => onVote(s.id, on)} />
                                {(s.mine || data.role !== "viewer") && (
                                    <button type="button" className="btn btn-ghost btn-small" onClick={() => run(() => api.delete(`${base}/suggestions/${s.id}`))} aria-label={`Remove the suggestion ${s.text}`}>
                                        Remove
                                    </button>
                                )}
                            </span>
                        </li>
                    ))}
                </ul>
                <form className="inline-controls" onSubmit={suggest.submit}>
                    <TextField label="Place to suggest" value={idea.text} onChange={(e) => setIdea((i) => ({ ...i, text: e.target.value }))} required minLength={2} maxLength={80} />
                    <TextField label="Why (optional)" value={idea.note} onChange={(e) => setIdea((i) => ({ ...i, note: e.target.value }))} maxLength={300} />
                    <Button type="submit" variant="ghost" busy={suggest.busy}>
                        Suggest
                    </Button>
                </form>
                <Alert>{suggest.error}</Alert>
            </section>

            <Modal open={Boolean(removing)} title={removing?.id === data.me ? "Leave this trip?" : "Remove from the trip?"} onClose={() => setRemoving(null)}>
                {removing && (
                    <>
                        <p>{removing.id === data.me ? "You will no longer see it. Expenses you took part in stay in its records." : `${removing.name} will no longer see this trip. Expenses they took part in stay in its records.`}</p>
                        <Button
                            onClick={() => {
                                run(() => api.delete(`${base}/members/${removing.id}`));
                                setRemoving(null);
                            }}
                        >
                            {removing.id === data.me ? "Yes, leave" : "Yes, remove"}
                        </Button>
                    </>
                )}
            </Modal>
        </>
    );
}
