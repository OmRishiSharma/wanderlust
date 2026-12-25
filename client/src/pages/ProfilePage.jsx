import { useRef, useState } from "react";
import { Link } from "react-router";
import Alert from "../components/ui/Alert.jsx";
import Button from "../components/ui/Button.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import SelectField from "../components/ui/SelectField.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import TextField from "../components/ui/TextField.jsx";
import { useToast } from "../components/ui/toastContext.js";
import { destinationPath, PATHS } from "../constants/paths.js";
import AccountTabs from "../features/account/AccountTabs.jsx";
import { useAuth } from "../features/auth/authContext.js";
import { useFetch } from "../hooks/useFetch.js";
import { useSubmit } from "../hooks/useSubmit.js";
import { api } from "../services/apiClient.js";

const STYLE_LABELS = { solo: "Solo", couple: "Couple", family: "Family", friends: "With friends", business: "Business" };
const title = (s) => s[0].toUpperCase() + s.slice(1);

export default function ProfilePage() {
    const profile = useFetch("/account/profile");
    const catalogue = useFetch("/destinations?limit=200");
    const dashboard = useFetch("/me/dashboard");
    const error = profile.error || catalogue.error;

    return (
        <div className="container page">
            <header>
                <p className="eyebrow">Your account</p>
                <h1>Profile</h1>
            </header>
            <AccountTabs />
            {error && <LoadError error={error} onRetry={() => (profile.reload(), catalogue.reload())} />}
            {!error && (!profile.data || !catalogue.data) && <Skeleton variant="block" count={2} label="Loading your profile" />}
            {profile.data && catalogue.data && (
                <>
                    <Photo uploadsEnabled={profile.data.uploadsEnabled} />
                    <Details data={profile.data} destinations={catalogue.data.destinations} />
                </>
            )}
            {dashboard.data && <Saved saved={dashboard.data.savedDestinations} onChange={dashboard.reload} />}
        </div>
    );
}

function Photo({ uploadsEnabled }) {
    const { user, setUser } = useAuth();
    const notify = useToast();
    const input = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    async function run(request, message) {
        setBusy(true);
        setError(null);
        try {
            setUser((await request()).user);
            notify(message);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
            if (input.current) input.current.value = "";
        }
    }

    function upload(file) {
        if (!file) return;
        const form = new FormData();
        form.append("avatar", file);
        run(() => api.post("/account/avatar", form), "Photo updated");
    }

    return (
        <section className="panel photo" aria-labelledby="photo-title">
            {user.avatarUrl ? (
                <img className="avatar" src={user.avatarUrl} alt="Your profile photo" />
            ) : (
                <span className="avatar" aria-hidden="true">
                    {(user.displayName || user.username)[0].toUpperCase()}
                </span>
            )}
            <div>
                <h2 id="photo-title">Profile photo</h2>
                <Alert>{error}</Alert>
                {uploadsEnabled ? (
                    <div className="actions">
                        <input ref={input} id="avatar" className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => upload(e.target.files[0])} />
                        <label className="btn btn-ghost" htmlFor="avatar">
                            {busy ? "Working…" : "Upload a photo"}
                        </label>
                        {user.avatarUrl && (
                            <Button variant="ghost" busy={busy} onClick={() => run(() => api.delete("/account/avatar"), "Photo removed")}>
                                Remove
                            </Button>
                        )}
                    </div>
                ) : (
                    <p className="muted">Photo uploads are not set up on this server.</p>
                )}
                <p className="muted small">JPG, PNG or WebP, up to 5 MB.</p>
            </div>
        </section>
    );
}

function Details({ data: { profile, options }, destinations }) {
    const { setUser } = useAuth();
    const notify = useToast();
    const p = profile.preferences;
    const [interests, setInterests] = useState(p.interests);
    const [places, setPlaces] = useState(p.preferredDestinations);

    const toggle = (set) => (value) => set((list) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]));

    const { busy, error, fields, submit } = useSubmit(async (values) => {
        const { displayName, bio, homeCity, homeCountry, phone, travelStyle, pace, budgetLevel, currency, dailyBudget } = values;
        const result = await api.patch("/account/profile", {
            displayName,
            bio,
            homeCity,
            homeCountry,
            phone,
            preferences: {
                travelStyle,
                pace,
                budgetLevel,
                currency,
                dailyBudget: dailyBudget === "" ? null : Number(dailyBudget),
                interests,
                preferredDestinations: places,
            },
        });
        setUser(result.user);
        notify("Profile saved");
    });

    const select = (name, label, list, labels) => (
        <SelectField label={label} name={name} defaultValue={p[name]}>
            <option value="">No preference</option>
            {list.map((v) => (
                <option key={v} value={v}>
                    {labels?.[v] || title(v)}
                </option>
            ))}
        </SelectField>
    );

    const chips = (list, selected, set, labelOf) => (
        <ul className="chips">
            {list.map((item) => {
                const [value, label] = labelOf(item);
                return (
                    <li key={value}>
                        <button type="button" className="chip" aria-pressed={selected.includes(value)} onClick={() => toggle(set)(value)}>
                            {label}
                        </button>
                    </li>
                );
            })}
        </ul>
    );

    return (
        <form onSubmit={submit} noValidate={false}>
            <section className="panel" aria-labelledby="details-title">
                <h2 id="details-title">Personal details</h2>
                <div className="form-grid">
                    <TextField label="Name" name="displayName" defaultValue={profile.displayName} maxLength={60} autoComplete="name" error={fields.displayName} />
                    <TextField label="Phone" name="phone" type="tel" defaultValue={profile.phone} maxLength={20} autoComplete="tel" error={fields.phone} />
                    <TextField label="Home city" name="homeCity" defaultValue={profile.homeCity} maxLength={60} autoComplete="address-level2" error={fields.homeCity} />
                    <TextField label="Home country" name="homeCountry" defaultValue={profile.homeCountry} maxLength={60} autoComplete="country-name" error={fields.homeCountry} />
                </div>
                <div className="field">
                    <label htmlFor="bio">About you</label>
                    <textarea id="bio" name="bio" className="input" rows={3} maxLength={500} defaultValue={profile.bio} />
                </div>
            </section>

            <section className="panel" aria-labelledby="prefs-title">
                <h2 id="prefs-title">Travel preferences</h2>
                <div className="form-grid">
                    {select("travelStyle", "Travel style", options.travelStyle, STYLE_LABELS)}
                    {select("pace", "Pace", options.pace)}
                    {select("budgetLevel", "Budget level", options.budgetLevel)}
                    {select("currency", "Preferred currency", options.currency, { INR: "INR", USD: "USD", EUR: "EUR" })}
                    <TextField label="Daily budget (INR)" name="dailyBudget" type="number" min={0} max={10000000} step={1} defaultValue={p.dailyBudget ?? ""} error={fields["preferences.dailyBudget"]} />
                </div>
                <fieldset>
                    <legend>What do you enjoy?</legend>
                    {chips(options.interests, interests, setInterests, (v) => [v, title(v)])}
                </fieldset>
                <fieldset>
                    <legend>Where would you like to go?</legend>
                    {chips(destinations, places, setPlaces, (d) => [d.slug, d.name])}
                </fieldset>
            </section>

            <Alert>{error}</Alert>
            <Button type="submit" busy={busy}>
                Save profile
            </Button>
        </form>
    );
}

function Saved({ saved, onChange }) {
    const notify = useToast();

    async function remove(d) {
        try {
            await api.post(`/destinations/${d.slug}/save`);
            notify(`${d.name} removed from saved places`);
            onChange();
        } catch (err) {
            notify(err.message);
        }
    }

    return (
        <section className="panel" aria-labelledby="saved-title">
            <h2 id="saved-title">Saved destinations</h2>
            {saved.length === 0 ? (
                <p className="muted">
                    Nothing saved yet. <Link to={PATHS.explore}>Explore destinations</Link>
                </p>
            ) : (
                <ul className="timeline">
                    {saved.map((d) => (
                        <li key={d.slug}>
                            <Link to={destinationPath(d.slug)}>
                                {d.name}, {d.country}
                            </Link>
                            <Button variant="ghost" onClick={() => remove(d)} aria-label={`Remove ${d.name}`}>
                                Remove
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
