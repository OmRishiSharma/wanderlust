import { useState } from "react";
import { useNavigate } from "react-router";
import Alert from "../components/ui/Alert.jsx";
import Button from "../components/ui/Button.jsx";
import Modal from "../components/ui/Modal.jsx";
import TextField from "../components/ui/TextField.jsx";
import { useToast } from "../components/ui/toastContext.js";
import { PATHS } from "../constants/paths.js";
import AccountTabs from "../features/account/AccountTabs.jsx";
import { authApi } from "../features/auth/authApi.js";
import { useAuth } from "../features/auth/authContext.js";
import VerifyBanner from "../features/auth/VerifyBanner.jsx";
import { useSubmit } from "../hooks/useSubmit.js";
import { api } from "../services/apiClient.js";

export default function SettingsPage() {
    const { user } = useAuth();
    const hasPassword = user.hasPassword !== false;

    return (
        <div className="container page">
            <header>
                <p className="eyebrow">Your account</p>
                <h1>Settings</h1>
            </header>
            <AccountTabs />
            <VerifyBanner />
            {hasPassword ? (
                <>
                    <EmailForm />
                    <PasswordForm />
                </>
            ) : (
                <SetPassword />
            )}
            <Sessions />
            <DeleteAccount hasPassword={hasPassword} />
        </div>
    );
}

// A form that clears itself and reports success.
function useSettingsForm(action) {
    const [version, setVersion] = useState(0);
    const form = useSubmit(async (values) => {
        await action(values);
        setVersion((v) => v + 1);
    });
    return { ...form, version };
}

function EmailForm() {
    const { user, setUser } = useAuth();
    const notify = useToast();
    const { busy, error, fields, submit, version } = useSettingsForm(async (values) => {
        setUser((await api.post("/account/email", values)).user);
        notify("Email changed. Check your inbox to verify it.");
    });

    return (
        <section className="panel narrow" aria-labelledby="email-title">
            <h2 id="email-title">Email address</h2>
            <p className="muted">
                {user.email} · {user.emailVerified ? "verified" : "not verified"}
            </p>
            <form key={version} onSubmit={submit}>
                <Alert>{error}</Alert>
                <TextField label="New email" name="email" type="email" autoComplete="email" required error={fields.email} />
                <TextField label="Password to confirm" name="password" type="password" autoComplete="current-password" required error={fields.password} />
                <Button type="submit" busy={busy}>
                    Change email
                </Button>
            </form>
        </section>
    );
}

function PasswordForm() {
    const notify = useToast();
    const { busy, error, fields, submit, version } = useSettingsForm(async (values) => {
        await api.post("/account/password", values);
        notify("Password changed. Other devices have been signed out.");
    });

    return (
        <section className="panel narrow" aria-labelledby="password-title">
            <h2 id="password-title">Password</h2>
            <form key={version} onSubmit={submit}>
                <Alert>{error}</Alert>
                <TextField label="Current password" name="currentPassword" type="password" autoComplete="current-password" required error={fields.currentPassword} />
                <TextField label="New password" name="newPassword" type="password" autoComplete="new-password" minLength={8} required error={fields.newPassword} />
                <Button type="submit" busy={busy}>
                    Change password
                </Button>
            </form>
        </section>
    );
}

function SetPassword() {
    const { user } = useAuth();
    const notify = useToast();

    async function send() {
        try {
            await authApi.forgot(user.email);
            notify(`Link sent to ${user.email}`);
        } catch (err) {
            notify(err.message);
        }
    }

    return (
        <section className="panel narrow" aria-labelledby="set-title">
            <h2 id="set-title">Password</h2>
            <p>You sign in with Google. Set a password to also sign in without it, or to change your email.</p>
            <Button variant="ghost" onClick={send}>
                Email me a link to set a password
            </Button>
        </section>
    );
}

function Sessions() {
    const notify = useToast();
    const [busy, setBusy] = useState(false);

    async function revoke() {
        setBusy(true);
        try {
            await api.post("/account/sessions/revoke");
            notify("Signed out on all other devices");
        } catch (err) {
            notify(err.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="panel narrow" aria-labelledby="sessions-title">
            <h2 id="sessions-title">Devices</h2>
            <p>Lost a phone or used a shared computer? End every session except this one.</p>
            <Button variant="ghost" onClick={revoke} busy={busy}>
                Sign out other devices
            </Button>
        </section>
    );
}

function DeleteAccount({ hasPassword }) {
    const { user, setUser } = useAuth();
    const navigate = useNavigate();
    const notify = useToast();
    const [open, setOpen] = useState(false);
    const { busy, error, submit } = useSubmit(async (values) => {
        await api.post("/account/delete", values);
        await navigate(PATHS.home);
        await new Promise((resolve) => setTimeout(resolve)); // the home page is shown before the guard can react
        setUser(null);
        notify("Your account has been deleted");
    });

    return (
        <section className="panel narrow" aria-labelledby="delete-title">
            <h2 id="delete-title">Delete account</h2>
            <p>Removes your profile, saved places, reviews and past bookings. This cannot be undone.</p>
            <Button variant="ghost" onClick={() => setOpen(true)}>
                Delete my account
            </Button>
            <Modal open={open} title="Delete your account?" onClose={() => setOpen(false)}>
                <form onSubmit={submit}>
                    <p>This cannot be undone.</p>
                    <Alert>{error}</Alert>
                    {hasPassword ? (
                        <TextField label="Enter your password" name="password" type="password" autoComplete="current-password" required />
                    ) : (
                        <TextField label={`Type your username (${user.username})`} name="confirm" autoComplete="off" required />
                    )}
                    <Button type="submit" busy={busy}>
                        Delete permanently
                    </Button>
                </form>
            </Modal>
        </section>
    );
}
