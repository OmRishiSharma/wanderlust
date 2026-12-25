import { useState } from "react";

// Wraps a form submission: busy flag, error message and per-field messages from the API.
export function useSubmit(action) {
    const [state, setState] = useState({ busy: false, error: null, fields: {} });

    async function submit(event) {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        setState({ busy: true, error: null, fields: {} });
        try {
            await action(values);
            setState({ busy: false, error: null, fields: {} });
        } catch (err) {
            const fields = Object.fromEntries((err.details || []).map((d) => [d.field, d.message]));
            setState({ busy: false, error: err.message, fields });
        }
    }

    return { ...state, submit };
}
