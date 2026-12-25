import LoadError from "../../components/ui/LoadError.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import { useFetch } from "../../hooks/useFetch.js";

const NAMES = {
    LCP: "Largest contentful paint",
    CLS: "Layout shift",
    INP: "Response to input",
    FCP: "First contentful paint",
    TTFB: "Time to first byte",
};

export default function Vitals() {
    const { data, error, reload } = useFetch("/admin/vitals");
    if (error) return <LoadError error={error} onRetry={reload} />;
    if (!data) return <Skeleton variant="block" />;
    if (!data.items.length) return <p className="muted">No measurements yet. They arrive from visits to the built app.</p>;

    return (
        <div className="table-scroll" role="group" aria-label="Web vitals" tabIndex={0}>
            <table>
                <caption className="muted small">Real visits over the last {data.days} days</caption>
                <thead>
                    <tr>
                        <th scope="col">Measure</th>
                        <th scope="col">Section</th>
                        <th scope="col">Visits</th>
                        <th scope="col">Good</th>
                        <th scope="col">Poor</th>
                    </tr>
                </thead>
                <tbody>
                    {data.items.map((row) => (
                        <tr key={`${row.metric}-${row.page}`}>
                            <th scope="row">{NAMES[row.metric]}</th>
                            <td>{row.page}</td>
                            <td>{row.samples}</td>
                            <td>{row.good}%</td>
                            <td>{row.poor}%</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
