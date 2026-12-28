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
                    <p>Discover places, plan trips and book stays, all in one place.</p>
                    <Link className="footer-cta" to={PATHS.assistant}>
                        Plan my next trip <span aria-hidden="true">&rarr;</span>
                    </Link>
                </div>
                <nav className="footer-links" aria-label="Footer">
                    <div>
                        <h2>Discover</h2>
                        <ul>
                            <li><Link to={PATHS.explore}>Destinations</Link></li>
                            <li><Link to={PATHS.assistant}>AI trip planner</Link></li>
                            <li><Link to={PATHS.tools}>Travel tools</Link></li>
                            <li><Link to={PATHS.community}>Travel community</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h2>Stays</h2>
                        <ul>
                            <li><a href="/listings">All stays</a></li>
                            <li><a href="/listings?category=Beach">Beach stays</a></li>
                            <li><a href="/listings?category=Mountain">Mountain stays</a></li>
                            <li><a href="/listings?category=City">City stays</a></li>
                            <li><a href="/listings?category=Cabin">Cabins</a></li>
                        </ul>
                    </div>
                    <div>
                        <h2>Your travel</h2>
                        <ul>
                            <li><Link to={PATHS.trips}>My trip plans</Link></li>
                            <li><a href="/trips">My bookings</a></li>
                            <li><a href="/favourites">Favourites</a></li>
                            <li><a href="/listings/new">Become a host</a></li>
                        </ul>
                    </div>
                </nav>
            </div>
            <div className="footer-bottom">
                <span>&copy; {new Date().getFullYear()} Wanderlust. A portfolio project.</span>
                <ul>
                    <li><a href="/privacy">Privacy</a></li>
                    <li><a href="/terms">Terms</a></li>
                    <li><a href="https://www.exchangerate-api.com" rel="noopener">Rates By Exchange Rate API</a></li>
                    <li><a href="#main">Back to top <span aria-hidden="true">&uarr;</span></a></li>
                </ul>
            </div>
        </footer>
    );
}
