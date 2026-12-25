import { Link, NavLink, useNavigate } from "react-router";
import { PATHS } from "../../constants/paths.js";
import { useAuth } from "../../features/auth/authContext.js";
import Button from "../ui/Button.jsx";

export default function NavBar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    async function signOut() {
        await logout();
        navigate(PATHS.home);
    }

    return (
        <header className="nav">
            <nav className="container" aria-label="Main">
                <Link className="brand" to={PATHS.home}>
                    Wanderlust
                </Link>
                {/* a plain link: stays are still served by Express */}
                <a href="/listings">Stays</a>
                {user ? (
                    <>
                        <NavLink to={PATHS.dashboard}>Dashboard</NavLink>
                        <Button variant="ghost" onClick={signOut}>
                            Log out
                        </Button>
                    </>
                ) : (
                    <>
                        <NavLink to={PATHS.login}>Log in</NavLink>
                        <NavLink to={PATHS.register}>Sign up</NavLink>
                    </>
                )}
            </nav>
        </header>
    );
}
