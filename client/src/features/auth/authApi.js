import { api } from "../../services/apiClient.js";

export const authApi = {
    me: () => api.get("/auth/me"),
    login: (credentials) => api.post("/auth/login", credentials),
    register: (details) => api.post("/auth/register", details),
    logout: () => api.post("/auth/logout"),
};
