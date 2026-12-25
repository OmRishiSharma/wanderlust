import { useState } from "react";
import { Link, useParams } from "react-router";
import Alert from "../components/ui/Alert.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import { PATHS } from "../constants/paths.js";
import { authApi } from "../features/auth/authApi.js";
import { useAuth } from "../features/auth/authContext.js";

// Confirmed with a button, so mail scanners that open links don't use up the token.
export default function VerifyPage() {
    const { token } = useParams();
    const { user, setUser } = useAuth();
    const [state, setState] = useState({ busy: false, done: false, error: null });

    async function confirm() {
        setState({ busy: true, done: false, error: null });
        try {
            await authApi.verify(token);
            if (user) setUser({ ...user, emailVerified: true });
            setState({ busy: false, done: true, error: null });
        } catch (err) {
            setState({ busy: false, done: false, error: err.message });
        }
    }

    return (
        <div className="container">
            <Card title="Verify your email">
                <Alert>{state.error}</Alert>
                {state.done ? (
                    <p role="status">
                        Email verified. <Link to={user ? PATHS.dashboard : PATHS.login}>Continue</Link>
                    </p>
                ) : (
                    <Button onClick={confirm} busy={state.busy}>
                        Confirm my email
                    </Button>
                )}
            </Card>
        </div>
    );
}
