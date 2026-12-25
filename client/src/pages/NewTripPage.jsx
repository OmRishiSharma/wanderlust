import { useNavigate, useSearchParams } from "react-router";
import LoadError from "../components/ui/LoadError.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { tripPath } from "../constants/paths.js";
import TripForm from "../features/trips/TripForm.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { api } from "../services/apiClient.js";

export default function NewTripPage() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const places = useFetch("/destinations?limit=200");
    const profile = useFetch("/account/profile"); // usual preferences pre-fill the form
    const error = places.error || profile.error;

    async function save(body) {
        const { trip } = await api.post("/trips", body);
        navigate(tripPath(trip.id));
    }

    let initial = null;
    if (places.data && profile.data) {
        const wanted = places.data.destinations.find((d) => d.slug === params.get("destination"));
        const p = profile.data.profile.preferences;
        initial = { destination: wanted?.name, title: wanted ? `Trip to ${wanted.name}` : "", currency: p.currency || "INR", preferences: p };
    }

    return (
        <div className="container page">
            <header>
                <p className="eyebrow">Planner</p>
                <h1>Plan a new trip</h1>
            </header>
            {error && <LoadError error={error} onRetry={() => (places.reload(), profile.reload())} />}
            {!initial && !error && <Skeleton variant="block" count={2} />}
            {initial && (
                <div className="panel narrow">
                    <TripForm initial={initial} places={places.data.destinations} save={save} submitLabel="Create trip" />
                </div>
            )}
        </div>
    );
}
