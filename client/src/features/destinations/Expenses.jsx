import { useState } from "react";
import SelectField from "../../components/ui/SelectField.jsx";
import { money } from "../../utils/format.js";

const LABELS = { stay: "Stay", food: "Food", transport: "Local transport", activities: "Activities" };

// Per-person estimate, as a table with a bar for each share.
export default function Expenses({ expenses, total, currency }) {
    const [days, setDays] = useState(1);
    return (
        <div className="panel expenses">
            <SelectField label="Trip length" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 7, 10, 14].map((n) => (
                    <option key={n} value={n}>
                        {n} {n === 1 ? "day" : "days"}
                    </option>
                ))}
            </SelectField>
            <table>
                <caption className="sr-only">Estimated cost for one traveller</caption>
                <tbody>
                    {expenses &&
                        Object.entries(LABELS).map(([key, label]) => (
                            <tr key={key}>
                                <th scope="row">
                                    {label}
                                    <span className="share" aria-hidden="true" style={{ width: `${(expenses[key] / total) * 100}%` }} />
                                </th>
                                <td>{money(expenses[key] * days, currency)}</td>
                            </tr>
                        ))}
                    <tr className="total">
                        <th scope="row">Total</th>
                        <td>{money(total * days, currency)}</td>
                    </tr>
                </tbody>
            </table>
            <p className="muted small">A rough estimate for one person, without flights.</p>
        </div>
    );
}
