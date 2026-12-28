// Same structure as server/src/views/partials/navbar.ejs: change both together.
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { PATHS } from "../../constants/paths.js";
import { useAuth } from "../../features/auth/authContext.js";
import Icon from "../ui/Icon.jsx";
import Logo from "./Logo.jsx";
import ThemeToggle from "./ThemeToggle.jsx";

const linkClass = ({ isActive }) => `nav-link${isActive ? " active" : ""}`;

export default function NavBar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const { pathname, state } = useLocation(); // state carries where to go after signing in
    const [openOn, setOpenOn] = useState(null); // the menu closes by itself when the page changes
    const open = openOn === pathname;
    const account = useRef(null);

    // the account dropdown closes on a click outside it
    useEffect(() => {
        const close = (e) => {
            if (account.current && !account.current.contains(e.target)) account.current.open = false;
        };
        document.addEventListener("click", close);
        return () => document.removeEventListener("click", close);
    }, []);

    function onKeyDown(e) {
        if (e.key !== "Escape") return;
        setOpenOn(null);
        if (account.current) account.current.open = false;
    }

    async function signOut() {
        // leave first: on a protected page the guard would otherwise send us to the login screen
        // and straight back here at the next sign-in, which may be someone else's
        await navigate(PATHS.home);
        await logout();
    }

    const name = user && (user.displayName || user.username);

    return (
        <header className="nav" onKeyDown={onKeyDown}>
            <div className="nav-inner">
                <Link className="brand" to={PATHS.home} aria-label="Wanderlust home">
                    <Logo />
                </Link>
                <nav id="nav-menu" className={`nav-links${open ? " is-open" : ""}`} aria-label="Main">
                    <NavLink className={linkClass} to={PATHS.explore}>Explore</NavLink>
                    <NavLink className={linkClass} to={PATHS.assistant}>WanderAI</NavLink>
                    <NavLink className={linkClass} to={PATHS.tools}>Tools</NavLink>
                    <NavLink className={linkClass} to={PATHS.community}>Community</NavLink>
                    {/* a plain link: stays are served by Express */}
                    <a className="nav-link" href="/listings">Stays</a>
                    {!user && (
                        <>
                            <Link className="nav-link nav-mobile-only" to={PATHS.login} state={state}>Log in</Link>
                            <Link className="nav-link nav-mobile-only" to={PATHS.register} state={state}>Sign up</Link>
                        </>
                    )}
                </nav>
                <div className="nav-actions">
                    <ThemeToggle />
                    {user ? (
                        // the key closes the dropdown when the page changes
                        <details className="user-menu" ref={account} key={pathname}>
                            <summary className="avatar-btn" aria-label="Account menu">
                                <span className="avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
                            </summary>
                            <div className="menu-panel">
                                <p className="menu-head">
                                    Signed in as
                                    <br />
                                    <strong>{name}</strong>
                                </p>
                                <Link to={PATHS.dashboard}>Dashboard</Link>
                                <Link to={PATHS.trips}>My trip plans</Link>
                                <a href="/trips">My bookings</a>
                                <a href="/favourites">Favourites</a>
                                <a href="/listings/new">Become a host</a>
                                <Link to={PATHS.profile}>Profile</Link>
                                {user.role === "admin" && <Link to={PATHS.admin}>Admin</Link>}
                                <button type="button" onClick={signOut}>Log out</button>
                            </div>
                        </details>
                    ) : (
                        <>
                            <Link className="btn btn-ghost nav-auth" to={PATHS.login} state={state}>Log in</Link>
                            <Link className="btn btn-primary nav-auth" to={PATHS.register} state={state}>Sign up</Link>
                        </>
                    )}
                    <button type="button" className="icon-btn nav-toggle" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="nav-menu" onClick={() => setOpenOn(open ? null : pathname)}>
                        <Icon name={open ? "close" : "menu"} />
                    </button>
                </div>
            </div>
        </header>
    );
}
