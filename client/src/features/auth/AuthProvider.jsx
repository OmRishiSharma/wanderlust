import { useCallback, useEffect, useMemo, useState } from "react";
import { authApi } from "./authApi.js";
import { AuthContext } from "./authContext.js";

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        authApi
            .me()
            .then((data) => active && setUser(data.user))
            .catch(() => {}) // treated as signed out
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, []);

    const login = useCallback(async (values) => setUser((await authApi.login(values)).user), []);
    const register = useCallback(async (values) => setUser((await authApi.register(values)).user), []);
    const logout = useCallback(async () => setUser((await authApi.logout()).user), []);

    const value = useMemo(() => ({ user, loading, login, register, logout, setUser }), [user, loading, login, register, logout]);
    return <AuthContext value={value}>{children}</AuthContext>;
}
