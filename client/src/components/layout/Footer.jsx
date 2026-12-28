// Same structure as server/src/views/partials/footer.ejs: change both together.
import { Link } from "react-router";
import { PATHS } from "../../constants/paths.js";
import Logo from "../navigation/Logo.jsx";

export default function Footer() {
    return (
        <footer className="footer">
            <div className="footer-inner">
                <div className="footer-brand">
                    <Link className="brand" to={PATHS.home}>
                        <Logo />
                    </Link>
                    <p>Discover places, plan trips, book stays.</p>
                </div>
                <nav className="footer-links" aria-label="Footer">
                    <div>
                        <h2>Discover</h2>
                        <Link to={PATHS.explore}>Destinations</Link>
                        <a href="/listings">Stays</a>
                        <Link to={PATHS.community}>Community</Link>
                    </div>
                    <div>
                        <h2>Your travel</h2>
                        <Link to={PATHS.trips}>My trip plans</Link>
                        <a href="/trips">My bookings</a>
                        <a href="/listings/new">Become a host</a>
                    </div>
                    <div>
                        <h2>Legal</h2>
                        <a href="/privacy">Privacy</a>
                        <a href="/terms">Terms</a>
                    </div>
                </nav>
            </div>
            <div className="footer-bottom">
                <span>&copy; {new Date().getFullYear()} Wanderlust. A portfolio project.</span>
                <a href="https://www.exchangerate-api.com" rel="noopener">Rates By Exchange Rate API</a>
            </div>
        </footer>
    );
}
