import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { PATHS } from "../../constants/paths.js";
import { useAuth } from "../../features/auth/authContext.js";
import Button from "../ui/Button.jsx";
import Icon from "../ui/Icon.jsx";
import ThemeToggle from "./ThemeToggle.jsx";

export default function NavBar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const { pathname, state } = useLocation(); // state carries where to go after signing in
    const [openOn, setOpenOn] = useState(null); // the menu closes by itself when the page changes
    const open = openOn === pathname;

    async function signOut() {
        // leave first: on a protected page the guard would otherwise send us to the login screen
        // and straight back here at the next sign-in, which may be someone else's
        await navigate(PATHS.home);
        await logout();
    }

    return (
        <header className="nav" onKeyDown={(e) => e.key === "Escape" && setOpenOn(null)}>
            <nav className="container" aria-label="Main">
                <Link className="brand" to={PATHS.home}>
                    Wanderlust<span aria-hidden="true">.</span>
                </Link>
                <ThemeToggle />
                <button type="button" className="icon-btn nav-toggle" aria-label="Menu" aria-expanded={open} aria-controls="nav-links" onClick={() => setOpenOn(open ? null : pathname)}>
                    <Icon name={open ? "close" : "menu"} />
                </button>
                <div id="nav-links" className={`nav-links${open ? " open" : ""}`}>
                    <NavLink to={PATHS.explore}>Explore</NavLink>
                    <NavLink to={PATHS.assistant}>WanderAI</NavLink>
                    <NavLink to={PATHS.tools}>Tools</NavLink>
                    <NavLink to={PATHS.community}>Community</NavLink>
                    {/* a plain link: stays are still served by Express */}
                    <a href="/listings">Stays</a>
                    {user ? (
                        <>
                            <NavLink to={PATHS.trips}>Trips</NavLink>
                            <NavLink to={PATHS.dashboard}>Dashboard</NavLink>
                            <NavLink to={PATHS.profile}>Profile</NavLink>
                            {user.role === "admin" && <NavLink to={PATHS.admin}>Admin</NavLink>}
                            <Button variant="ghost" onClick={signOut}>
                                Log out
                            </Button>
                        </>
                    ) : (
                        <>
                            <NavLink to={PATHS.login} state={state}>
                                Log in
                            </NavLink>
                            <NavLink to={PATHS.register} state={state}>
                                Sign up
                            </NavLink>
                        </>
                    )}
                </div>
            </nav>
        </header>
    );
}
