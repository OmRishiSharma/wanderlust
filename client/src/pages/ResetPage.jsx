import { useState } from "react";
import { Link, useParams } from "react-router";
import Alert from "../components/ui/Alert.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import TextField from "../components/ui/TextField.jsx";
import { PATHS } from "../constants/paths.js";
import { authApi } from "../features/auth/authApi.js";
import { useAuth } from "../features/auth/authContext.js";
import { useSubmit } from "../hooks/useSubmit.js";

export default function ResetPage() {
    const { token } = useParams();
    const { setUser } = useAuth();
    const [done, setDone] = useState(false);
    const { busy, error, fields, submit } = useSubmit(async ({ password }) => {
        await authApi.reset(token, password);
        setUser(null); // a reset ends every session, including this one
        setDone(true);
    });

    return (
        <div className="container">
            <Card title="Choose a new password">
                {done ? (
                    <p role="status">
                        Password updated. <Link to={PATHS.login}>Log in with your new password</Link>.
                    </p>
                ) : (
                    <form onSubmit={submit}>
                        <Alert>{error}</Alert>
                        <TextField label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required error={fields.password} />
                        <Button type="submit" busy={busy}>
                            Save password
                        </Button>
                        <p className="form-links">
                            <Link to={PATHS.forgot}>Request a new link</Link>
                        </p>
                    </form>
                )}
            </Card>
        </div>
    );
}
