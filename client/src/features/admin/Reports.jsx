import { Link } from "react-router";
import Button from "../../components/ui/Button.jsx";
import LoadError from "../../components/ui/LoadError.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import { postPath } from "../../constants/paths.js";
import { useFetch } from "../../hooks/useFetch.js";
import { api } from "../../services/apiClient.js";
import { useAdminAction } from "./useAdminAction.js";

const KINDS = { post: "Post", comment: "Comment", review: "Destination review" };

export default function Reports() {
    const { data, error, reload } = useFetch("/admin/reports");
    const run = useAdminAction(reload);
    if (error) return <LoadError error={error} onRetry={reload} />;
    if (!data) return <Skeleton variant="block" />;
    if (!data.items.length) return <p className="muted">Nothing has been reported.</p>;

    return (
        <ul className="members" aria-label="Reported content">
            {data.items.map((r) => (
                <li key={r.id}>
                    <span>
                        <strong>{KINDS[r.kind]}</strong> by {r.author}
                        <span className="muted small">
                            {" "}
                            · {r.count} {r.count === 1 ? "report" : "reports"}
                        </span>
                        <span className="block">{r.text}</span>
                        <span className="block muted small">Reasons: {r.reasons.join("; ")}</span>
                        {r.postId && <Link to={postPath(r.postId)}>Open the post</Link>}
                    </span>
                    <span className="member-actions">
                        <Button variant="ghost" onClick={() => run(() => api.post(`/admin/reports/${r.id}`, { action: "dismiss" }), "Report dismissed")} aria-label={`Keep the ${r.kind} by ${r.author}`}>
                            Keep it
                        </Button>
                        <Button onClick={() => run(() => api.post(`/admin/reports/${r.id}`, { action: "remove" }), "Removed")} aria-label={`Remove the ${r.kind} by ${r.author}`}>
                            Remove
                        </Button>
                    </span>
                </li>
            ))}
        </ul>
    );
}
