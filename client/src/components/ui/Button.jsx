export default function Button({ variant = "primary", busy = false, disabled, children, ...props }) {
    return (
        <button className={`btn btn-${variant}`} disabled={disabled || busy} aria-busy={busy} {...props}>
            {children}
        </button>
    );
}
