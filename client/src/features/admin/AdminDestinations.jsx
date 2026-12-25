import { useState } from "react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import LoadError from "../../components/ui/LoadError.jsx";
import Modal from "../../components/ui/Modal.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import { useSubmit } from "../../hooks/useSubmit.js";
import { api } from "../../services/apiClient.js";
import { parseAttractions, toLines } from "./attractionLines.js";
import { useAdminAction } from "./useAdminAction.js";

const list = (text) => text.split(",").map((s) => s.trim()).filter(Boolean);
const lines = (text) => text.split("\n").map((s) => s.trim()).filter(Boolean);
const COSTS = ["stay", "food", "transport", "activities"];

export default function AdminDestinations() {
    const { data, error, reload } = useFetch("/admin/destinations");
    const run = useAdminAction(reload);
    const [editing, setEditing] = useState(null); // {} = a new one
    const [doomed, setDoomed] = useState(null);

    if (error) return <LoadError error={error} onRetry={reload} />;
    if (!data) return <Skeleton variant="block" />;

    return (
        <>
            <Button onClick={() => setEditing({})}>Add destination</Button>
            <ul className="timeline">
                {data.destinations.map((d) => (
                    <li key={d.slug}>
                        <span>
                            <strong>{d.name}</strong>, {d.country}
                        </span>
                        <span className="actions">
                            <Button variant="ghost" onClick={() => setEditing(d)} aria-label={`Edit ${d.name}`}>
                                Edit
                            </Button>
                            <Button variant="ghost" onClick={() => setDoomed(d)} aria-label={`Delete ${d.name}`}>
                                Delete
                            </Button>
                        </span>
                    </li>
                ))}
            </ul>
            <Modal open={Boolean(editing)} title={editing?.slug ? `Edit ${editing.name}` : "New destination"} onClose={() => setEditing(null)}>
                {editing && (
                    <DestinationForm
                        value={editing}
                        onSaved={() => {
                            setEditing(null);
                            reload();
                        }}
                    />
                )}
            </Modal>
            <Modal open={Boolean(doomed)} title="Delete permanently?" onClose={() => setDoomed(null)}>
                {doomed && (
                    <>
                        <p>{doomed.name} will be removed from the guide and from saved lists.</p>
                        <Button
                            onClick={() => {
                                run(() => api.delete(`/admin/destinations/${doomed.slug}`), "Deleted");
                                setDoomed(null);
                            }}
                        >
                            Yes, delete
                        </Button>
                    </>
                )}
            </Modal>
        </>
    );
}

function DestinationForm({ value, onSaved }) {
    const { busy, error, submit } = useSubmit(async (form) => {
        const { stay, food, transport, activities, ...rest } = form;
        const costs = { stay, food, transport, activities };
        const filled = COSTS.filter((k) => costs[k] !== "");
        if (filled.length && filled.length < COSTS.length) throw new Error("Fill in all four cost parts, or leave all of them empty.");
        const body = {
            ...rest,
            images: lines(form.images),
            tags: list(form.tags),
            bestMonths: list(form.bestMonths).map(Number),
            travelTips: lines(form.travelTips),
            avgDailyCost: Number(form.avgDailyCost),
            expenses: filled.length ? Object.fromEntries(COSTS.map((k) => [k, Number(costs[k])])) : null,
            lat: Number(form.lat),
            lng: Number(form.lng),
            attractions: parseAttractions(form.attractions),
            nearby: parseAttractions(form.nearby),
        };
        await (value.slug ? api.put(`/admin/destinations/${value.slug}`, body) : api.post("/admin/destinations", body));
        onSaved();
    });
    const text = (name, label, props) => <TextField label={label} name={name} defaultValue={value[name] ?? ""} {...props} />;
    const area = (name, label, initial, rows) => (
        <div className="field">
            <label htmlFor={`d-${name}`}>{label}</label>
            <textarea id={`d-${name}`} className="input" name={name} rows={rows} defaultValue={initial} />
        </div>
    );

    return (
        <form onSubmit={submit}>
            <Alert>{error}</Alert>
            <div className="form-grid">
                {text("name", "Name", { required: true })}
                {text("city", "Nearest city")}
                {text("country", "Country", { required: true })}
                {text("region", "Region")}
                {text("avgDailyCost", "Daily cost (INR)", { type: "number", min: 0, required: true })}
                {text("lat", "Latitude", { type: "number", step: "any", required: true })}
                {text("lng", "Longitude", { type: "number", step: "any", required: true })}
            </div>
            <div className="form-grid">
                {COSTS.map((k) => (
                    <TextField key={k} label={`Cost per day: ${k}`} name={k} type="number" min={0} defaultValue={value.expenses?.[k] ?? ""} />
                ))}
            </div>
            {area("images", "Image links, one per line (Unsplash or Cloudinary)", (value.images || []).join("\n"), 3)}
            <TextField label="Tags, comma separated" name="tags" defaultValue={(value.tags || []).join(", ")} />
            <TextField label="Best months as numbers, comma separated" name="bestMonths" defaultValue={(value.bestMonths || []).join(", ")} />
            {area("description", "Description", value.description || "", 3)}
            {area("travelTips", "Travel tips, one per line", (value.travelTips || []).join("\n"), 4)}
            {area("attractions", "Attractions, one per line: name | note | latitude | longitude", toLines(value.attractions), 6)}
            {area("nearby", "Nearby places, same format", toLines(value.nearby), 4)}
            <Button type="submit" busy={busy}>
                Save destination
            </Button>
        </form>
    );
}
