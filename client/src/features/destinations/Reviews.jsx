import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import Rating from "../../components/ui/Rating.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import { useToast } from "../../components/ui/toastContext.js";
import { Link, useLocation } from "react-router";
import { PATHS } from "../../constants/paths.js";
import { useSubmit } from "../../hooks/useSubmit.js";
import { api } from "../../services/apiClient.js";
import { date } from "../../utils/format.js";
import { useAuth } from "../auth/authContext.js";

export default function Reviews({ slug, name, reviews, reviewed, onChange }) {
    const { user } = useAuth();
    const { pathname } = useLocation();
    const notify = useToast();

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
                            <p className="muted small">
                                {r.author} · {date(r.createdAt)}
                            </p>
                            {r.canDelete && (
                                <Button variant="ghost" onClick={() => remove(r.id)} aria-label={`Delete review by ${r.author}`}>
                                    Delete
                                </Button>
                            )}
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
            {user && !reviewed && <ReviewForm slug={slug} onChange={onChange} />}
        </section>
    );
}

function ReviewForm({ slug, onChange }) {
    const notify = useToast();
    const { busy, error, fields, submit } = useSubmit(async ({ rating, comment }) => {
        await api.post(`/destinations/${slug}/reviews`, { rating: Number(rating), comment });
        notify("Thanks for your review");
        onChange();
    });

    return (
        <form className="panel narrow review-form" onSubmit={submit} aria-label="Write a review">
            <h3>Write a review</h3>
            <Alert>{error}</Alert>
            <SelectField label="Your rating" name="rating" required defaultValue="">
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
                <label htmlFor="review-text">Your experience</label>
                <textarea id="review-text" name="comment" className="input" rows={3} minLength={3} maxLength={1000} required />
                {fields.comment && <p className="field-error">{fields.comment}</p>}
            </div>
            <Button type="submit" busy={busy}>
                Post review
            </Button>
        </form>
    );
}
