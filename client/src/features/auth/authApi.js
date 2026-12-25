import { api } from "../../services/apiClient.js";

export const authApi = {
    me: () => api.get("/auth/me"),
    login: (credentials) => api.post("/auth/login", credentials),
    register: (details) => api.post("/auth/register", details),
    logout: () => api.post("/auth/logout"),
    forgot: (email) => api.post("/auth/forgot", { email }),
    reset: (token, password) => api.post(`/auth/reset/${encodeURIComponent(token)}`, { password }),
    verify: (token) => api.post(`/auth/verify/${encodeURIComponent(token)}`),
    resendVerification: () => api.post("/auth/verify/resend"),
};
