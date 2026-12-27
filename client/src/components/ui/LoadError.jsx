import Button from "./Button.jsx";

// `as="h1"` when this is all there is on the page.
export default function LoadError({ error, onRetry, as: Heading = "h2" }) {
    return (
        <div className="empty" role="alert">
            <Heading>We could not load this</Heading>
            <p>{error.message}</p>
            {error.status !== 404 && (
                <Button variant="ghost" onClick={onRetry}>
                    Try again
                </Button>
            )}
        </div>
    );
}
