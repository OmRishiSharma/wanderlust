import LoadError from "../../components/ui/LoadError.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import { dayLabel } from "../trips/tripUtils.js";

// Current conditions and forecast for [lng, lat]. With `from` and `to` (yyyy-mm-dd) only
// those dates are listed.
export default function Weather({ coordinates, from, to }) {
    const [lng, lat] = coordinates;
    const { data, error, reload } = useFetch(`/tools/weather?lat=${lat}&lng=${lng}`);

    if (error) return <LoadError error={error} onRetry={reload} />;
    if (!data) return <Skeleton variant="block" count={1} label="Loading weather" />;

    const { current, days } = data;
    const shown = from ? days.filter((d) => d.date >= from && d.date <= to) : days.slice(0, 7);
    const tips = shown.flatMap((d) => d.tips.map((tip) => ({ date: d.date, tip })));

    return (
        <div className="weather">
            <p>
                <span className="weather-now">{current.temperature}°C</span> {current.label}, feels like {current.feelsLike}°C, wind {current.windKmh} km/h
                <span className="muted small"> (now)</span>
            </p>
            {from && shown.length === 0 && (
                <p className="muted">
                    No forecast for your dates yet. Forecasts reach {days.length} days ahead, up to {dayLabel(days.at(-1).date)}.
                </p>
            )}
            {from && shown.length > 0 && to > days.at(-1).date && <p className="muted small">Later dates are beyond the forecast.</p>}
            {shown.length > 0 && (
                // a long list scrolls sideways; tabIndex lets the keyboard do it too
                <ul className="forecast" aria-label="Forecast" tabIndex={0}>
                    {shown.map((d) => (
                        <li key={d.date}>
                            <strong>{dayLabel(d.date)}</strong>
                            <span>{d.label}</span>
                            <span>
                                {d.max}° / {d.min}°
                            </span>
                            <span className="muted">{d.rainChance === null ? "Rain: unknown" : `Rain: ${d.rainChance}%`}</span>
                        </li>
                    ))}
                </ul>
            )}
            {tips.length > 0 && (
                <ul className="tips" aria-label="Weather advice">
                    {tips.slice(0, 5).map(({ date, tip }) => (
                        <li key={date + tip}>
                            <strong>{dayLabel(date)}:</strong> {tip}
                        </li>
                    ))}
                </ul>
            )}
            <p className="muted small">
                Weather data by{" "}
                <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
                    Open-Meteo.com
                </a>
            </p>
        </div>
    );
}
