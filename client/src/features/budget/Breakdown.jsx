import { money } from "../../utils/format.js";
import { CATEGORIES } from "./budgetUtils.js";

// Spent against planned for each category. The bar is a share of that category's budget,
// or of the largest category when it has none.
export function ByCategory({ data }) {
    const { byCategory, budget, trip } = data;
    const largest = Math.max(...Object.values(byCategory), 1);
    return (
        <table className="breakdown">
            <thead>
                <tr>
                    <th scope="col">Category</th>
                    <th scope="col">Spent</th>
                    <th scope="col">Budget</th>
                </tr>
            </thead>
            <tbody>
                {Object.entries(CATEGORIES).map(([key, label]) => {
                    const spent = byCategory[key];
                    const limit = budget.categories[key];
                    const over = Boolean(limit) && spent > limit;
                    return (
                        <tr key={key}>
                            <th scope="row">
                                {label}
                                {over && <span className="warn small"> · over</span>}
                                <span className="meter" aria-hidden="true">
                                    <span
                                        className={over ? "over" : undefined}
                                        style={{ width: `${Math.min(100, (spent / (limit || largest)) * 100)}%` }}
                                    />
                                </span>
                            </th>
                            <td>{money(spent, trip.currency)}</td>
                            <td>{limit === null ? "Not set" : money(limit, trip.currency)}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

const short = (date) =>
    new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(date));

export function Daily({ data }) {
    const { daily, trip } = data;
    const max = Math.max(...daily.map((d) => d.total), 1);
    return (
        <>
            {/* scrolls sideways for long trips; each bar is focusable, so the keyboard can too */}
            <ul className="bars daily no-print" aria-label="Spending by day">
                {daily.map((d) => (
                    <li key={d.date}>
                        <button type="button" className="bar" aria-label={`${short(d.date)}: ${money(d.total, trip.currency)}`}>
                            <span className="bar-track">
                                <span className="bar-fill" style={{ height: `${(d.total / max) * 100}%` }}>
                                    <span className="bar-tip">{money(d.total, trip.currency)}</span>
                                </span>
                            </span>
                            <span className="bar-label">{short(d.date)}</span>
                        </button>
                    </li>
                ))}
            </ul>
            {/* the printed report has no chart, so it carries the table itself */}
            <div className="print-only">
                <DayTable daily={daily} currency={trip.currency} />
            </div>
            <details className="no-print">
                <summary>View as table</summary>
                <DayTable daily={daily} currency={trip.currency} />
            </details>
        </>
    );
}

function DayTable({ daily, currency }) {
    return (
        <table>
            <thead>
                <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Spent</th>
                </tr>
            </thead>
            <tbody>
                {daily.map((d) => (
                    <tr key={d.date}>
                        <th scope="row">
                            {short(d.date)}
                            {!d.inTrip && <span className="muted small"> (outside the trip dates)</span>}
                        </th>
                        <td>{money(d.total, currency)}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
