import { Link } from "react-router";
import Rating from "../../components/ui/Rating.jsx";
import { destinationPath } from "../../constants/paths.js";
import { money, sized } from "../../utils/format.js";
import SaveButton from "./SaveButton.jsx";

export default function DestinationCard({ destination: d, level: Heading = "h3" }) {
    return (
        <article className="dest-card">
            <div className="media">
                <img src={sized(d.image, 640)} alt="" loading="lazy" width="640" height="480" />
            </div>
            <SaveButton destination={d} compact />
            <div className="body">
                <p className="eyebrow">{d.country}</p>
                <Heading className="dest-title">
                    <Link to={destinationPath(d.slug)}>{d.name}</Link>
                </Heading>
                <p className="meta">
                    <span>
                        <strong>{money(d.avgDailyCost, d.currency)}</strong> <span className="muted">a day, est.</span>
                    </span>
                    <Rating value={d.rating} />
                </p>
            </div>
        </article>
    );
}
