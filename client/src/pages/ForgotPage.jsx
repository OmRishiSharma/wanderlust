import { useState } from "react";
import { Link } from "react-router";
import Alert from "../components/ui/Alert.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import TextField from "../components/ui/TextField.jsx";
import { PATHS } from "../constants/paths.js";
import { authApi } from "../features/auth/authApi.js";
import { useSubmit } from "../hooks/useSubmit.js";

export default function ForgotPage() {
    const [sent, setSent] = useState(false);
    const { busy, error, fields, submit } = useSubmit(async ({ email }) => {
        await authApi.forgot(email);
        setSent(true);
    });

    return (
        <div className="container">
            <Card title="Reset your password">
                {sent ? (
                    <p role="status">If an account exists for that email, a reset link is on its way. It expires in 1 hour.</p>
                ) : (
                    <form onSubmit={submit}>
                        <Alert>{error}</Alert>
                        <TextField label="Email" name="email" type="email" autoComplete="email" required error={fields.email} />
                        <Button type="submit" busy={busy}>
                            Send reset link
                        </Button>
                    </form>
                )}
                <p className="form-links">
                    <Link to={PATHS.login}>Back to log in</Link>
                </p>
            </Card>
        </div>
    );
}
