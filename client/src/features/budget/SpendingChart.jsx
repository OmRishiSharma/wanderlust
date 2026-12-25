import { money } from "../../utils/format.js";

const label = (month, style = "short") => new Intl.DateTimeFormat("en-GB", { month: style, timeZone: "UTC" }).format(new Date(`${month}-01`));

// One series (spend per month): one hue, no legend, value on hover/focus plus a table.
export default function SpendingChart({ months, currency }) {
    const max = Math.max(...months.map((m) => m.total), 1);
    return (
        <>
            <ul className="bars" aria-label="Booked spend by check-in month">
                {months.map((m) => (
                    <li key={m.month}>
                        <button type="button" className="bar">
                            <span className="bar-track">
                                <span className="bar-fill" style={{ height: `${(m.total / max) * 100}%` }}>
                                    <span className="bar-tip">
                                        {money(m.total, currency)}
                                    </span>
                                </span>
                            </span>
                            <span className="bar-label">{label(m.month)}</span>
                        </button>
                    </li>
                ))}
            </ul>
            <details>
                <summary>View as table</summary>
                <table>
                    <thead>
                        <tr>
                            <th scope="col">Month</th>
                            <th scope="col">Spend</th>
                        </tr>
                    </thead>
                    <tbody>
                        {months.map((m) => (
                            <tr key={m.month}>
                                <th scope="row">
                                    {label(m.month, "long")} {m.month.slice(0, 4)}
                                </th>
                                <td>{money(m.total, currency)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </details>
        </>
    );
}
