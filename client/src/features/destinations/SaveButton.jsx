import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import Icon from "../../components/ui/Icon.jsx";
import { useToast } from "../../components/ui/toastContext.js";
import { PATHS } from "../../constants/paths.js";
import { api } from "../../services/apiClient.js";
import { useAuth } from "../auth/authContext.js";

// Save or remove a destination. `compact` is the heart on a card; otherwise a labelled button.
export default function SaveButton({ destination: d, compact = false }) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const { pathname, search } = useLocation();
    const notify = useToast();
    const [override, setOverride] = useState(null);
    const [busy, setBusy] = useState(false);
    const saved = override ?? d.saved;

    async function toggle() {
        if (!user) return navigate(PATHS.login, { state: { from: pathname + search } });
        setBusy(true);
        try {
            const result = await api.post(`/destinations/${d.slug}/save`);
            setOverride(result.saved);
            notify(result.saved ? `${d.name} saved to your dashboard` : `${d.name} removed from saved places`);
        } catch (err) {
            notify(err.message);
        } finally {
            setBusy(false);
        }
        return undefined;
    }

    const heart = <Icon name="heart" filled={saved} />;
    return compact ? (
        <button type="button" className="icon-btn save-heart" onClick={toggle} disabled={busy} aria-pressed={saved} aria-label={`Save ${d.name}`}>
            {heart}
        </button>
    ) : (
        <button type="button" className="btn btn-ghost" onClick={toggle} disabled={busy} aria-pressed={saved}>
            {heart} {saved ? "Saved" : "Save"}
        </button>
    );
}
