import { useId, useState } from "react";
import Icon from "./Icon.jsx";

export default function TextField({ label, error, type, ...props }) {
    const id = useId();
    const [visible, setVisible] = useState(false);
    const password = type === "password";
    const input = <input id={id} type={password && visible ? "text" : type} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} {...props} />;
    const toggle = `${visible ? "Hide" : "Show"} ${label.toLowerCase()}`;

    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            {password ? (
                <div className="pw">
                    {input}
                    <button type="button" className="pw-eye" aria-label={toggle} title={toggle} aria-controls={id} onClick={() => setVisible(!visible)}>
                        <Icon name={visible ? "eyeOff" : "eye"} />
                    </button>
                </div>
            ) : (
                input
            )}
            {error && (
                <p id={`${id}-error`} className="field-error">
                    {error}
                </p>
            )}
        </div>
    );
}
