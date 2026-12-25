import { useState } from "react";
import Button from "../../components/ui/Button.jsx";
import { useToast } from "../../components/ui/toastContext.js";
import { authApi } from "./authApi.js";
import { useAuth } from "./authContext.js";

export default function VerifyBanner() {
    const { user } = useAuth();
    const notify = useToast();
    const [busy, setBusy] = useState(false);
    if (user?.emailVerified !== false) return null;

    async function resend() {
        setBusy(true);
        try {
            await authApi.resendVerification();
            notify(`Verification link sent to ${user.email}`);
        } catch (err) {
            notify(err.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="banner">
            <p>Your email address is not verified yet.</p>
            <Button variant="ghost" onClick={resend} busy={busy}>
                Resend link
            </Button>
        </div>
    );
}
