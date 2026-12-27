import { useParams } from "react-router";
import Button from "../components/ui/Button.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import Timeline from "../features/trips/Timeline.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { date } from "../utils/format.js";

// A read-only itinerary for anyone with the link.
export default function SharedTripPage() {
    const { token } = useParams();
    const { data, error, reload } = useFetch(`/shared/${encodeURIComponent(token)}`);
    const trip = data?.trip;

    return (
        <div className="container page trip">
            {error && <LoadError as="h1" error={error} onRetry={reload} />}
            {!trip && !error && <Skeleton variant="block" count={3} label="Loading itinerary" />}
            {trip && (
                <>
                    <header className="trip-head">
                        <p className="eyebrow">Shared itinerary · {trip.destination}</p>
                        <h1>{trip.title}</h1>
                        <p className="muted">
                            {date(trip.startDate)} to {date(trip.endDate)} · {trip.travellers} {trip.travellers === 1 ? "traveller" : "travellers"}
                        </p>
                        <div className="actions no-print">
                            <Button variant="ghost" onClick={() => window.print()}>
                                Export PDF
                            </Button>
                        </div>
                    </header>
                    {trip.days.map((day) => (
                        <Timeline key={day.number} day={day} />
                    ))}
                </>
            )}
        </div>
    );
}
