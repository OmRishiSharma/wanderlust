import { Navigate, Outlet, useLocation } from "react-router";
import EmptyState from "../components/ui/EmptyState.jsx";
import Spinner from "../components/ui/Spinner.jsx";
import { PATHS } from "../constants/paths.js";
import { useAuth } from "../features/auth/authContext.js";

// Client-side convenience only: the API enforces access on every request.
export default function RequireAuth({ role }) {
    const { user, loading } = useAuth();
    const location = useLocation();
    if (loading) return <Spinner />;
    if (!user) return <Navigate to={PATHS.login} replace state={{ from: location.pathname + location.search }} />;
    if (role && user.role !== role) {
        return (
            <div className="container page">
                <EmptyState title="Not available" as="h1">
                    <p>This area is for administrators.</p>
                </EmptyState>
            </div>
        );
    }
    return <Outlet />;
}
