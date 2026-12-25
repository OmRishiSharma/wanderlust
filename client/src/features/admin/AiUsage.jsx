import LoadError from "../../components/ui/LoadError.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import { useFetch } from "../../hooks/useFetch.js";

const COLUMNS = [["travellers", "Travellers"], ["requests", "Requests"], ["inputTokens", "Tokens in"], ["outputTokens", "Tokens out"], ["failures", "Failures"]];

export default function AiUsage() {
    const { data, error, reload } = useFetch("/admin/ai-usage");
    if (error) return <LoadError error={error} onRetry={reload} />;
    if (!data) return <Skeleton variant="block" />;
    if (!data.days.length) return <p className="muted">No AI requests in the last 14 days.</p>;
    return (
        <div className="scroll-x" tabIndex={0} role="region" aria-label="AI usage by day">
            <table className="data-table">
                <thead>
                    <tr>
                        <th scope="col">Day (UTC)</th>
                        {COLUMNS.map(([key, label]) => (
                            <th key={key} scope="col">
                                {label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {data.days.map((d) => (
                        <tr key={d.day}>
                            <th scope="row">{d.day}</th>
                            {COLUMNS.map(([key]) => (
                                <td key={key}>{d[key].toLocaleString("en-IN")}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
