import { Link, Navigate, useLocation } from "react-router";
import Alert from "../components/ui/Alert.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import TextField from "../components/ui/TextField.jsx";
import { PATHS } from "../constants/paths.js";
import { useAuth } from "../features/auth/authContext.js";
import { useSubmit } from "../hooks/useSubmit.js";

export default function LoginPage() {
    const { user, login } = useAuth();
    const from = useLocation().state?.from || PATHS.dashboard;
    const { busy, error, fields, submit } = useSubmit((values) => login({ ...values, remember: values.remember === "on" }));
    if (user) return <Navigate to={from} replace />;

    return (
        <div className="container">
            <Card title="Log in">
                <form onSubmit={submit}>
                    <Alert>{error}</Alert>
                    <TextField label="Username or email" name="username" autoComplete="username" required error={fields.username} />
                    <TextField label="Password" name="password" type="password" autoComplete="current-password" required error={fields.password} />
                    <label className="check">
                        <input type="checkbox" name="remember" defaultChecked /> Keep me signed in
                    </label>
                    <Button type="submit" busy={busy}>
                        Log in
                    </Button>
                    <p className="form-links">
                        <Link to={PATHS.forgot}>Forgot your password?</Link>
                        {/* Google sign-in runs on the server-rendered page */}
                        <a href={`/login?next=${encodeURIComponent(`/app${from}`)}`}>Sign in with Google</a>
                    </p>
                </form>
            </Card>
        </div>
    );
}
