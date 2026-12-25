import { Navigate, Outlet, useLocation } from "react-router";
import Spinner from "../components/ui/Spinner.jsx";
import { PATHS } from "../constants/paths.js";
import { useAuth } from "../features/auth/authContext.js";

// Client-side convenience only: the API enforces access on every request.
export default function RequireAuth() {
    const { user, loading } = useAuth();
    const location = useLocation();
    if (loading) return <Spinner />;
    if (!user) return <Navigate to={PATHS.login} replace state={{ from: location.pathname }} />;
    return <Outlet />;
}
