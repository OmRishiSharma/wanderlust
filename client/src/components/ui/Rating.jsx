import Icon from "./Icon.jsx";

export default function Rating({ value, count }) {
    if (!value) return <span className="muted">No reviews yet</span>;
    return (
        <span className="rating">
            <Icon name="star" filled />
            <span className="sr-only">Rated </span>
            <strong>{value.toFixed(1)}</strong>
            {count !== undefined && <span className="muted">({count} {count === 1 ? "review" : "reviews"})</span>}
        </span>
    );
}
