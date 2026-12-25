import Button from "./Button.jsx";

export default function LoadError({ error, onRetry }) {
    return (
        <div className="empty" role="alert">
            <h2>We could not load this</h2>
            <p>{error.message}</p>
            {error.status !== 404 && (
                <Button variant="ghost" onClick={onRetry}>
                    Try again
                </Button>
            )}
        </div>
    );
}
