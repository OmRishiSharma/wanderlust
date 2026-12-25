import { Link } from "react-router";
import { PATHS } from "../../constants/paths.js";

export default function Footer() {
    return (
        <footer className="footer">
            <div className="container">
                <p className="muted">Wanderlust. Discover places, plan trips, book stays.</p>
                <ul aria-label="Footer">
                    <li>
                        <Link to={PATHS.explore}>Destinations</Link>
                    </li>
                    <li>
                        <a href="/listings">Stays</a>
                    </li>
                    <li>
                        <a href="/privacy">Privacy</a>
                    </li>
                    <li>
                        <a href="/terms">Terms</a>
                    </li>
                    <li>
                        <a href="https://www.exchangerate-api.com" rel="noopener">Rates By Exchange Rate API</a>
                    </li>
                </ul>
            </div>
        </footer>
    );
}
