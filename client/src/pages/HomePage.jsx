import { Link } from "react-router";
import Card from "../components/ui/Card.jsx";
import { PATHS } from "../constants/paths.js";
import { useAuth } from "../features/auth/authContext.js";

export default function HomePage() {
    const { user } = useAuth();
    return (
        <Card title="Plan your next journey">
            <p>Wanderlust 2.0 is being built: discovery, trips, budgets and an AI travel assistant.</p>
            <p>
                <Link to={user ? PATHS.dashboard : PATHS.register}>{user ? "Go to your dashboard" : "Create an account"}</Link>
            </p>
        </Card>
    );
}
