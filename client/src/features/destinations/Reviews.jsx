import { useState } from "react";
import { Link, useLocation } from "react-router";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import Modal from "../../components/ui/Modal.jsx";
import Rating from "../../components/ui/Rating.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import { useToast } from "../../components/ui/toastContext.js";
import { PATHS, travellerPath } from "../../constants/paths.js";
import { useSubmit } from "../../hooks/useSubmit.js";
import { api } from "../../services/apiClient.js";
import { date } from "../../utils/format.js";
import { useAuth } from "../auth/authContext.js";
import PhotoInput, { formWith, Photos } from "../community/PhotoInput.jsx";
import ReportButton from "../community/ReportButton.jsx";

export default function Reviews({ slug, name, reviews, reviewed, onChange }) {
    const { user } = useAuth();
    const { pathname } = useLocation();
    const notify = useToast();
    const [editing, setEditing] = useState(null);

    async function remove(id) {
        try {
            await api.delete(`/destinations/${slug}/reviews/${id}`);
            notify("Review removed");
            onChange();
        } catch (err) {
            notify(err.message);
        }
    }

    return (
        <section className="section" aria-labelledby="reviews">
            <h2 id="reviews">Traveller reviews</h2>
            {reviews.length === 0 ? (
                <EmptyState title="No reviews yet">
                    <p>Been to {name}? Yours can be the first.</p>
                </EmptyState>
            ) : (
                <ul className="grid">
                    {reviews.map((r) => (
                        <li key={r.id} className="panel">
                            <Rating value={r.rating} />
                            <blockquote>{r.comment}</blockquote>
                            <Photos images={r.images} alt={`Photo from ${r.author}`} />
                            <p className="muted small">
                                {r.username ? <Link to={travellerPath(r.username)}>{r.author}</Link> : r.author} · {date(r.createdAt)}
                                {r.edited && " (edited)"}
                            </p>
                            <div className="post-actions">
                                {r.mine && (
                                    <Button variant="ghost" onClick={() => setEditing(r)}>
                                        Edit your review
                                    </Button>
                                )}
                                {r.canDelete && (
                                    <Button variant="ghost" onClick={() => remove(r.id)} aria-label={`Delete review by ${r.author}`}>
                                        Delete
                                    </Button>
                                )}
                                {user && !r.mine && <ReportButton kind="review" id={r.id} what={`the review by ${r.author}`} />}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {!user && (
                <p>
                    <Link to={PATHS.login} state={{ from: pathname }}>
                        Sign in to write a review
                    </Link>
                </p>
            )}
            {user && !reviewed && <ReviewForm slug={slug} onSaved={() => (notify("Thanks for your review"), onChange())} />}
            <Modal open={Boolean(editing)} title="Edit your review" onClose={() => setEditing(null)}>
                {editing && <ReviewForm slug={slug} review={editing} onSaved={() => (setEditing(null), notify("Review updated"), onChange())} />}
            </Modal>
        </section>
    );
}

function ReviewForm({ slug, review, onSaved }) {
    const [files, setFiles] = useState([]);
    const [removed, setRemoved] = useState([]);
    const { busy, error, fields, submit } = useSubmit(async ({ rating, comment }) => {
        const form = formWith({ rating, comment }, files, removed);
        const base = `/destinations/${slug}/reviews`;
        await (review ? api.patch(`${base}/${review.id}`, form) : api.post(base, form));
        onSaved();
    });
    const id = review ? "edit-review" : "new-review";

    return (
        <form className={review ? undefined : "panel narrow review-form"} onSubmit={submit} aria-label={review ? "Edit your review" : "Write a review"}>
            {!review && <h3>Write a review</h3>}
            <Alert>{error}</Alert>
            <SelectField label="Your rating" name="rating" required defaultValue={review?.rating || ""}>
                <option value="" disabled>
                    Choose…
                </option>
                {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                        {n} {n === 1 ? "star" : "stars"}
                    </option>
                ))}
            </SelectField>
            <div className="field">
                <label htmlFor={`${id}-text`}>Your experience</label>
                <textarea id={`${id}-text`} name="comment" className="input" rows={3} minLength={3} maxLength={1000} required defaultValue={review?.comment} />
                {fields.comment && <p className="field-error">{fields.comment}</p>}
            </div>
            <PhotoInput id={`${id}-photos`} existing={review?.images} removed={removed} onRemoved={setRemoved} onFiles={setFiles} max={4} />
            <Button type="submit" busy={busy}>
                {review ? "Save changes" : "Post review"}
            </Button>
        </form>
    );
}
