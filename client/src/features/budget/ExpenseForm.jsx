import { useState } from "react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import { useSubmit } from "../../hooks/useSubmit.js";
import { api } from "../../services/apiClient.js";
import { CATEGORIES, localToday, METHODS } from "./budgetUtils.js";

const MAX_RECEIPT = 3 * 1024 * 1024;
const options = (map) =>
    Object.entries(map).map(([v, label]) => (
        <option key={v} value={v}>
            {label}
        </option>
    ));

// Adds or edits one expense; `onSaved(data, warning)` receives the refreshed budget.
export default function ExpenseForm({ data, expense, onSaved }) {
    const e = expense || {};
    const { trip, people } = data;
    const codes = useFetch("/tools/currencies").data?.currencies || [...new Set([e.currency, trip.currency, "INR", "USD", "EUR"].filter(Boolean))];
    const [currency, setCurrency] = useState(e.currency || trip.currency);
    const [between, setBetween] = useState(e.splitBetween?.length ? e.splitBetween : people.map((p) => p.id));
    const [file, setFile] = useState(null);
    const [removeReceipt, setRemoveReceipt] = useState(false);

    const { busy, error, fields, submit } = useSubmit(async (form) => {
        if (file && file.size > MAX_RECEIPT) throw new Error("A receipt can be at most 3 MB.");
        if (people.length > 1 && !between.length) throw new Error("Choose who shares this expense.");
        const body = {
            title: form.title,
            amount: Number(form.amount),
            currency,
            category: form.category,
            spentOn: form.spentOn,
            method: form.method,
            notes: form.notes,
            ...(people.length > 1 && { paidBy: form.paidBy, splitBetween: between.length === people.length ? [] : between }),
        };
        const base = `/trips/${trip.id}/expenses`;
        let result = expense ? await api.patch(`${base}/${expense.id}`, body) : await api.post(base, body);
        const id = expense?.id || result.savedId;
        // the expense is saved by now: a failing receipt is reported, not allowed to repeat it
        try {
            if (file) {
                const upload = new FormData();
                upload.append("receipt", file);
                result = await api.put(`${base}/${id}/receipt`, upload);
            } else if (removeReceipt) result = await api.delete(`${base}/${id}/receipt`);
        } catch (err) {
            onSaved(result, `The expense was saved, but not its receipt: ${err.message}`);
            return;
        }
        onSaved(result);
    });

    const toggle = (id) => setBetween((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

    return (
        <form onSubmit={submit}>
            <Alert>{error}</Alert>
            <TextField label="What was it?" name="title" defaultValue={e.title} maxLength={120} required error={fields.title} />
            <div className="form-grid">
                <TextField label="Amount" name="amount" type="number" min={0.01} step="any" defaultValue={e.amount ?? ""} required error={fields.amount} />
                <SelectField label="Currency" value={currency} onChange={(ev) => setCurrency(ev.target.value)}>
                    {codes.map((c) => (
                        <option key={c}>{c}</option>
                    ))}
                </SelectField>
                <SelectField label="Category" name="category" defaultValue={e.category || "food"}>
                    {options(CATEGORIES)}
                </SelectField>
                <TextField label="Payment date" name="spentOn" type="date" defaultValue={e.spentOn || localToday()} required error={fields.spentOn} />
                <SelectField label="Payment method" name="method" defaultValue={e.method || "cash"}>
                    {options(METHODS)}
                </SelectField>
                {people.length > 1 && (
                    <SelectField label="Paid by" name="paidBy" defaultValue={e.paidBy || people[0].id}>
                        {people.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.name}
                            </option>
                        ))}
                    </SelectField>
                )}
            </div>
            {currency !== trip.currency && <p className="muted small">Converted to {trip.currency} at today’s rate and kept at that rate.</p>}
            {people.length > 1 && (
                <fieldset className="checks">
                    <legend>Shared equally between</legend>
                    {people.map((p) => (
                        <label key={p.id}>
                            <input type="checkbox" checked={between.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name}
                        </label>
                    ))}
                </fieldset>
            )}
            <div className="field">
                <label htmlFor="expense-notes">Notes</label>
                <textarea id="expense-notes" name="notes" className="input" rows={2} maxLength={1000} defaultValue={e.notes || ""} />
            </div>
            <TextField label="Receipt (photo or PDF, up to 3 MB)" type="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" onChange={(ev) => setFile(ev.target.files[0] || null)} />
            {e.receipt && (
                <label className="checks">
                    <input type="checkbox" checked={removeReceipt} onChange={(ev) => setRemoveReceipt(ev.target.checked)} /> Remove the attached receipt
                </label>
            )}
            <Button type="submit" busy={busy}>
                {expense ? "Save changes" : "Add expense"}
            </Button>
        </form>
    );
}
