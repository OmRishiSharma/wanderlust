import { useState } from "react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { api } from "../../services/apiClient.js";
import { money } from "../../utils/format.js";
import { CATEGORIES } from "./budgetUtils.js";

const text = (v) => (v === null || v === undefined ? "" : String(v));
const number = (v) => (v === "" ? null : Number(v));

// The trip budget and how it is divided, with suggestions that fill the form but save nothing.
export default function BudgetPlan({ data, onSaved }) {
    const { trip, budget } = data;
    const [form, setForm] = useState(() => ({ total: text(budget.overall), ...Object.fromEntries(Object.keys(CATEGORIES).map((c) => [c, text(budget.categories[c])])) }));
    const [advice, setAdvice] = useState({ busy: false, result: null, error: "" });
    const allocated = Object.keys(CATEGORIES).reduce((n, c) => n + (Number(form[c]) || 0), 0);
    const total = number(form.total);

    const { busy, error, submit } = useSubmit(async () => {
        const categories = Object.fromEntries(Object.keys(CATEGORIES).map((c) => [c, number(form[c])]));
        onSaved(await api.put(`/trips/${trip.id}/budget`, { total, categories }));
    });

    async function suggest() {
        setAdvice({ busy: true, result: null, error: "" });
        try {
            setAdvice({ busy: false, result: await api.post(`/trips/${trip.id}/budget/recommend`), error: "" });
        } catch (err) {
            setAdvice({ busy: false, result: null, error: err.message });
        }
    }
    const fill = () => {
        setForm((f) => ({ ...f, ...Object.fromEntries(advice.result.items.map((i) => [i.category, String(i.amount)])) }));
        setAdvice((a) => ({ ...a, result: null }));
    };
    const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
    const { result } = advice;

    return (
        <section className="panel no-print" aria-labelledby="plan-title">
            <h2 id="plan-title">Budget plan</h2>
            <form onSubmit={submit}>
                <Alert>{error}</Alert>
                <div className="form-grid">
                    <TextField label={`Total budget (${trip.currency})`} type="number" min={0} step="any" value={form.total} onChange={set("total")} />
                    {Object.entries(CATEGORIES).map(([key, label]) => (
                        <TextField key={key} label={label} type="number" min={0} step="any" value={form[key]} onChange={set(key)} />
                    ))}
                </div>
                <p className={total !== null && allocated > total ? "warn small" : "muted small"} role="status">
                    {money(allocated, trip.currency)} divided into categories
                    {total === null ? " (used as the total)." : allocated > total ? `, ${money(allocated - total, trip.currency)} more than the total.` : `, ${money(total - allocated, trip.currency)} not yet divided.`}
                </p>
                <div className="actions">
                    <Button type="submit" busy={busy}>
                        Save budget
                    </Button>
                    <Button type="button" variant="ghost" busy={advice.busy} onClick={suggest}>
                        Suggest a budget
                    </Button>
                </div>
            </form>
            {advice.error && (
                <p className="field-error" role="alert">
                    {advice.error}
                </p>
            )}
            {result && (
                <div className="suggestion" role="status">
                    {result.notice && <p>{result.notice}</p>}
                    {result.items && (
                        <>
                            <p>
                                <strong>{result.source === "ai" ? "WanderAI suggests" : "From the destination guide"}</strong>, for the whole group:
                            </p>
                            <ul>
                                {result.items.map((i) => (
                                    <li key={i.category}>
                                        {CATEGORIES[i.category]}: <strong>{money(i.amount, result.currency)}</strong>
                                        {i.note && <span className="muted"> · {i.note}</span>}
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                    {result.advice.map((a) => (
                        <p key={a} className="small">
                            {a}
                        </p>
                    ))}
                    {result.items && (
                        <>
                            <p className="muted small">Estimates only. Using them fills the form; press Save budget to keep them.</p>
                            <Button variant="ghost" onClick={fill}>
                                Use these amounts
                            </Button>
                        </>
                    )}
                </div>
            )}
        </section>
    );
}
