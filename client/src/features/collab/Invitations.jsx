import { useNavigate } from "react-router";
import Button from "../../components/ui/Button.jsx";
import { useToast } from "../../components/ui/toastContext.js";
import { tripPath } from "../../constants/paths.js";
import { useFetch } from "../../hooks/useFetch.js";
import { api } from "../../services/apiClient.js";
import { date } from "../../utils/format.js";

export default function Invitations() {
    const { data, reload } = useFetch("/invitations");
    const navigate = useNavigate();
    const notify = useToast();
    if (!data?.invitations.length) return null;

    const act = async (request, then) => {
        try {
            then(await request());
        } catch (err) {
            notify(err.message);
            reload();
        }
    };

    return (
        <section className="panel section" aria-labelledby="invitations-title">
            <h2 id="invitations-title">Invitations</h2>
            <ul className="members">
                {data.invitations.map((i) => (
                    <li key={i.id}>
                        <span>
                            <strong>{i.title}</strong> from {i.from}
                            <span className="block muted small">
                                {i.destination} · {date(i.startDate)} to {date(i.endDate)} · {i.role === "editor" ? "you can edit" : "you can view"}
                            </span>
                        </span>
                        <span className="member-actions">
                            <Button onClick={() => act(() => api.post(`/invitations/${i.id}/accept`), (r) => navigate(tripPath(r.tripId)))} aria-label={`Join ${i.title}`}>
                                Join
                            </Button>
                            <Button variant="ghost" onClick={() => act(() => api.delete(`/invitations/${i.id}`), reload)} aria-label={`Decline ${i.title}`}>
                                Decline
                            </Button>
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
