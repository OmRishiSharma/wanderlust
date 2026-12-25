export default function Skeleton({ variant = "card", count = 1, label = "Loading" }) {
    const items = Array.from({ length: count }, (_, i) => <span key={i} className={`skeleton skeleton-${variant}`} />);
    return (
        <div role="status">
            <span className="sr-only">{label}…</span>
            <div className={variant === "card" ? "grid" : undefined} aria-hidden="true">
                {items}
            </div>
        </div>
    );
}
