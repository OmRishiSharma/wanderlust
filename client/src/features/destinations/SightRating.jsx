import { useState } from "react";
import { useToast } from "../../components/ui/toastContext.js";
import { api } from "../../services/apiClient.js";
import { useAuth } from "../auth/authContext.js";

// The average stars of one sight, and the signed-in traveller's own.
export default function SightRating({ slug, sight }) {
    const { user } = useAuth();
    const notify = useToast();
    const [state, setState] = useState({ rating: sight.rating, ratings: sight.ratings, myRating: sight.myRating });

    async function rate(value) {
        try {
            setState(await api.put(`/destinations/${slug}/attractions/rating`, { name: sight.name, rating: Number(value) }));
        } catch (err) {
            notify(err.message);
        }
    }

    return (
        <p className="sight-rating small">
            <span className="muted">{state.ratings ? `★ ${state.rating} from ${state.ratings} ${state.ratings === 1 ? "traveller" : "travellers"}` : "Not rated yet"}</span>
            {user && (
                <select aria-label={`Your rating for ${sight.name}`} value={state.myRating || ""} onChange={(e) => rate(e.target.value)}>
                    <option value="" disabled>
                        Rate
                    </option>
                    {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                            {n} ★
                        </option>
                    ))}
                </select>
            )}
        </p>
    );
}
