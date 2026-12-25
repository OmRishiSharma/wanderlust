import { Link } from "react-router";
import Card from "../components/ui/Card.jsx";
import { PATHS } from "../constants/paths.js";

export default function NotFoundPage() {
    return (
        <Card title="Page not found">
            <Link to={PATHS.home}>Back home</Link>
        </Card>
    );
}
