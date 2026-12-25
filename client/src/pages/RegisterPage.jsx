import { Navigate, useLocation } from "react-router";
import Alert from "../components/ui/Alert.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import TextField from "../components/ui/TextField.jsx";
import { PATHS } from "../constants/paths.js";
import { useAuth } from "../features/auth/authContext.js";
import { useSubmit } from "../hooks/useSubmit.js";

export default function RegisterPage() {
    const { user, register } = useAuth();
    const from = useLocation().state?.from || PATHS.dashboard;
    const { busy, error, fields, submit } = useSubmit(register);
    if (user) return <Navigate to={from} replace />;

    return (
        <div className="container">
        <Card title="Create your account">
            <form onSubmit={submit}>
                <Alert>{error}</Alert>
                <TextField label="Username" name="username" autoComplete="username" minLength={3} maxLength={30} required error={fields.username} />
                <TextField label="Email" name="email" type="email" autoComplete="email" required error={fields.email} />
                <TextField label="Password" name="password" type="password" autoComplete="new-password" minLength={8} required error={fields.password} />
                <Button type="submit" busy={busy}>
                    Sign up
                </Button>
            </form>
        </Card>
        </div>
    );
}
