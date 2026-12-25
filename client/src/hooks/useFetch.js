import { useCallback, useEffect, useState } from "react";
import { api } from "../services/apiClient.js";

// GET a JSON resource (pass null to skip). Keeps the previous data while the next request
// runs; stale replies are ignored.
export function useFetch(path) {
    const [attempt, setAttempt] = useState(0);
    const key = path && `${attempt}:${path}`;
    const [state, setState] = useState({ key: null, data: null, error: null });

    useEffect(() => {
        if (!path) return undefined;
        let active = true;
        api.get(path)
            .then((data) => active && setState({ key, data, error: null }))
            .catch((error) => active && setState({ key, data: null, error }));
        return () => {
            active = false;
        };
    }, [path, key]);

    const reload = useCallback(() => setAttempt((n) => n + 1), []);
    const loading = Boolean(path) && state.key !== key;
    return { data: path ? state.data : null, error: path && !loading ? state.error : null, loading, reload };
}
