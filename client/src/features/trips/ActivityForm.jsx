import { useState } from "react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { api } from "../../services/apiClient.js";
import PlacePicker from "../maps/PlacePicker.jsx";
import { dayLabel, TYPES } from "./tripUtils.js";

const number = (v) => (v === "" ? null : Number(v));

export default function ActivityForm({ trip, day, activity, onSaved }) {
    const a = activity || {};
    const [title, setTitle] = useState(a.title || "");
    const [place, setPlace] = useState({ name: a.placeName || "", lat: a.coordinates?.[1] ?? "", lng: a.coordinates?.[0] ?? "" });

    const [picking, setPicking] = useState(false);

    function pickSight(name) {
        const sight = trip.guide.attractions.find((s) => s.name === name);
        if (!sight) return;
        setTitle(sight.name);
        setPlace({ name: sight.name, lat: sight.coordinates?.[1] ?? "", lng: sight.coordinates?.[0] ?? "" });
    }

    const { busy, error, fields, submit } = useSubmit(async (form) => {
        if ((place.lat === "") !== (place.lng === "")) throw new Error("Give both latitude and longitude, or neither.");
        const body = {
            title,
            type: form.type,
            startTime: form.startTime,
            durationMinutes: number(form.durationMinutes),
            cost: number(form.cost),
            currency: form.currency,
            notes: form.notes,
            placeName: place.name,
            lat: number(String(place.lat)),
            lng: number(String(place.lng)),
        };
        const base = `/trips/${trip.id}`;
        let result = activity
            ? await api.patch(`${base}/activities/${activity.id}`, body)
            : await api.post(`${base}/days/${day.id}/activities`, body);
        if (activity && form.day !== day.id) result = await api.put(`${base}/activities/${activity.id}/position`, { dayId: form.day, index: 100 });
        onSaved(result.trip);
    });

    const at = (key) => ({ value: place[key], onChange: (e) => setPlace((p) => ({ ...p, [key]: e.target.value })) });

    return (
        <form onSubmit={submit}>
            <Alert>{error}</Alert>
            {trip.guide && !activity && (
                <SelectField label={`Start from a sight in ${trip.guide.name}`} defaultValue="" onChange={(e) => pickSight(e.target.value)}>
                    <option value="">Or type your own below</option>
                    {trip.guide.attractions.map((s) => (
                        <option key={s.name} value={s.name}>
                            {s.name}
                        </option>
                    ))}
                </SelectField>
            )}
            <TextField label="Activity" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required error={fields.title} />
            <div className="form-grid">
                <SelectField label="Type" name="type" defaultValue={a.type || "activity"}>
                    {Object.entries(TYPES).map(([v, label]) => (
                        <option key={v} value={v}>
                            {label}
                        </option>
                    ))}
                </SelectField>
                <TextField label="Start time" name="startTime" type="time" defaultValue={a.startTime || ""} error={fields.startTime} />
                <TextField label="Duration (minutes)" name="durationMinutes" type="number" min={0} max={1440} step={5} defaultValue={a.durationMinutes ?? ""} />
                <TextField label="Cost for the group" name="cost" type="number" min={0} step="any" defaultValue={a.cost ?? ""} />
                <SelectField label="Currency" name="currency" defaultValue={a.currency || trip.cost.currency}>
                    {["INR", "USD", "EUR"].map((c) => (
                        <option key={c}>{c}</option>
                    ))}
                </SelectField>
                {activity && (
                    <SelectField label="Day" name="day" defaultValue={day.id}>
                        {trip.days.map((d) => (
                            <option key={d.id} value={d.id}>
                                Day {d.number}, {dayLabel(d.date)}
                            </option>
                        ))}
                    </SelectField>
                )}
            </div>
            <TextField label="Place" {...at("name")} maxLength={160} />
            <p>
                <button type="button" className="btn btn-ghost btn-small" aria-expanded={picking} onClick={() => setPicking((v) => !v)}>
                    {picking ? "Hide the map" : "Find on the map"}
                </button>
            </p>
            {picking && <PlacePicker value={place} around={trip.guide?.coordinates} onChange={setPlace} />}
            <div className="form-grid">
                <TextField label="Latitude" type="number" step="any" min={-90} max={90} {...at("lat")} />
                <TextField label="Longitude" type="number" step="any" min={-180} max={180} {...at("lng")} />
            </div>
            <div className="field">
                <label htmlFor="activity-notes">Notes (not shown on the public link)</label>
                <textarea id="activity-notes" name="notes" className="input" rows={3} maxLength={1000} defaultValue={a.notes || ""} />
            </div>
            <Button type="submit" busy={busy}>
                {activity ? "Save changes" : "Add to day"}
            </Button>
        </form>
    );
}
