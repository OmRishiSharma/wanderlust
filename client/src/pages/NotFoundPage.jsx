import { Link } from "react-router";
import Card from "../components/ui/Card.jsx";
import { PATHS } from "../constants/paths.js";

export default function NotFoundPage() {
    return (
        <div className="container">
            <Card title="Page not found">
                <p>That page has wandered off.</p>
                <Link to={PATHS.home}>Back home</Link>
            </Card>
        </div>
    );
}
