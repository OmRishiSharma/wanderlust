import { ROUTE_NOTE, travelTime } from "./routeUtils.js";

// Totals and the legs between consecutive named stops.
export default function RouteSummary({ route, names }) {
    return (
        <div className="route-summary" role="status">
            <p>
                <strong>
                    {route.distanceKm} km, about {travelTime(route.durationMin)}
                </strong>{" "}
                of travel
            </p>
            <ol className="legs" aria-label="Legs">
                {route.legs.map((leg, i) => (
                    <li key={i}>
                        {names[i]} → {names[i + 1]}
                        <span className="muted">
                            {" "}
                            {leg.distanceKm} km · {travelTime(leg.durationMin)}
                        </span>
                    </li>
                ))}
            </ol>
            <p className="muted small">
                {ROUTE_NOTE}{" "}
                <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">
                    Fix the map
                </a>
            </p>
        </div>
    );
}
