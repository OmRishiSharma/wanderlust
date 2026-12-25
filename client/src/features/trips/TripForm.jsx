import { useState } from "react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import TextField from "../../components/ui/TextField.jsx";

const title = (s) => s[0].toUpperCase() + s.slice(1);
const STYLES = ["solo", "couple", "family", "friends", "business"];
const PACES = ["relaxed", "balanced", "full"];
const INTERESTS = ["beach", "mountain", "city", "culture", "food", "nature", "adventure", "romantic", "luxury"];

// Creates or edits a trip. `save(body)` does the request and may throw an ApiError.
export default function TripForm({ initial, places, save, submitLabel }) {
    const [interests, setInterests] = useState(initial.preferences?.interests || []);
    const [state, setState] = useState({ busy: false, error: null, confirm: null });

    async function send(body) {
        setState({ busy: true, error: null, confirm: null });
        try {
            await save(body);
            setState({ busy: false, error: null, confirm: null });
        } catch (err) {
            // 409: shortening would delete planned activities, so ask first
            const confirm = err.status === 409 && !body.removeExtraDays ? { ...body, removeExtraDays: true } : null;
            setState({ busy: false, error: err.message, confirm });
        }
    }

    function submit(event) {
        event.preventDefault();
        const { travelStyle, pace, travellers, budget, ...rest } = Object.fromEntries(new FormData(event.currentTarget));
        send({
            ...rest,
            travellers: Number(travellers),
            budget: budget === "" ? null : Number(budget),
            preferences: { travelStyle, pace, interests },
        });
    }

    const toggle = (value) => setInterests((list) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]));
    const select = (name, label, options) => (
        <SelectField label={label} name={name} defaultValue={initial.preferences?.[name] || ""}>
            <option value="">No preference</option>
            {options.map((v) => (
                <option key={v} value={v}>
                    {title(v)}
                </option>
            ))}
        </SelectField>
    );

    return (
        <form onSubmit={submit}>
            <TextField label="Trip name" name="title" defaultValue={initial.title || ""} minLength={2} maxLength={120} required />
            <TextField label="Destination" name="destination" list="trip-places" defaultValue={initial.destination || ""} minLength={2} maxLength={80} required />
            <datalist id="trip-places">
                {places.map((p) => (
                    <option key={p.slug} value={p.name} />
                ))}
            </datalist>
            <div className="form-grid">
                <TextField label="Start date" name="startDate" type="date" defaultValue={initial.startDate || ""} required />
                <TextField label="End date" name="endDate" type="date" defaultValue={initial.endDate || ""} required />
                <TextField label="Travellers" name="travellers" type="number" min={1} max={50} defaultValue={initial.travellers || 1} required />
                <TextField label="Budget for the group" name="budget" type="number" min={0} step="any" defaultValue={initial.budget ?? ""} />
                <SelectField label="Budget currency" name="currency" defaultValue={initial.currency || "INR"}>
                    {["INR", "USD", "EUR"].map((c) => (
                        <option key={c}>{c}</option>
                    ))}
                </SelectField>
                {select("travelStyle", "Travel style", STYLES)}
                {select("pace", "Pace", PACES)}
            </div>
            <fieldset>
                <legend>What is this trip about?</legend>
                <ul className="chips">
                    {INTERESTS.map((v) => (
                        <li key={v}>
                            <button type="button" className="chip" aria-pressed={interests.includes(v)} onClick={() => toggle(v)}>
                                {title(v)}
                            </button>
                        </li>
                    ))}
                </ul>
            </fieldset>
            <div className="field">
                <label htmlFor="trip-description">Description</label>
                <textarea id="trip-description" name="description" className="input" rows={3} maxLength={2000} defaultValue={initial.description || ""} />
            </div>
            <Alert>{state.error}</Alert>
            <div className="actions">
                <Button type="submit" busy={state.busy}>
                    {submitLabel}
                </Button>
                {state.confirm && (
                    <Button type="button" variant="ghost" onClick={() => send(state.confirm)}>
                        Shorten and delete those activities
                    </Button>
                )}
            </div>
        </form>
    );
}
