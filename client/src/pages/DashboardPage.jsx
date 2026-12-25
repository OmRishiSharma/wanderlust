import Card from "../components/ui/Card.jsx";
import { useAuth } from "../features/auth/authContext.js";

export default function DashboardPage() {
    const { user } = useAuth();
    return (
        <Card title={`Welcome, ${user.displayName || user.username}`}>
            <p>Your trips, saved destinations and budgets will appear here.</p>
            <ul>
                <li>
                    <a href="/trips">Your booked stays</a>
                </li>
                <li>
                    <a href="/favourites">Favourites</a>
                </li>
                <li>
                    <a href="/profile">Profile settings</a>
                </li>
            </ul>
        </Card>
    );
}
