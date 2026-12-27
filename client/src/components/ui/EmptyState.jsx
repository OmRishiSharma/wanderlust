export default function EmptyState({ title, children, as: Heading = "h3" }) {
    return (
        <div className="empty">
            <Heading>{title}</Heading>
            {children}
        </div>
    );
}
