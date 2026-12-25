import { useState } from "react";
import SelectField from "../../components/ui/SelectField.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import { date } from "../../utils/format.js";

const format = (amount, currency) => new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
const names = new Intl.DisplayNames(["en"], { type: "currency" });

export default function Converter({ amount = 1000, from = "INR", to = "USD", amountLabel = "Amount" }) {
    const [form, setForm] = useState({ amount: String(amount), from, to });
    const list = useFetch("/tools/currencies");
    const codes = list.data?.currencies || [...new Set([form.from, form.to])];
    const number = Number(form.amount);
    const usable = form.amount !== "" && number >= 0;
    const { data, error } = useFetch(usable ? `/tools/rates?from=${form.from}&to=${form.to}&amount=${number}` : null);
    const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

    const picker = (key, label) => (
        <SelectField label={label} value={form[key]} onChange={set(key)}>
            {codes.map((c) => (
                <option key={c} value={c}>
                    {c} · {names.of(c)}
                </option>
            ))}
        </SelectField>
    );
    // ignore a reply that belongs to the previous choice
    const shown = data && data.from === form.from && data.to === form.to && data.amount === number ? data : null;

    return (
        <div className="converter">
            <div className="form-grid">
                <TextField label={amountLabel} type="number" min={0} step="any" value={form.amount} onChange={set("amount")} />
                {picker("from", "From")}
                {picker("to", "To")}
            </div>
            <div role="status">
                {error && <p className="field-error">{error.message}</p>}
                {usable && shown && (
                    <>
                        <p className="converted">
                            {format(number, shown.from)} = <strong>{format(shown.converted, shown.to)}</strong>
                        </p>
                        <p className="muted small">
                            1 {shown.from} = {Number(shown.rate.toPrecision(5))} {shown.to}.{" "}
                            {shown.live && shown.updatedAt
                                ? `Rates last updated ${date(shown.updatedAt)}.`
                                : "Approximate built-in rate: live rates are unavailable."}
                        </p>
                    </>
                )}
            </div>
            <p className="muted small">
                <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">
                    Rates By Exchange Rate API
                </a>
                . Your bank or card will add its own charges.
            </p>
        </div>
    );
}
