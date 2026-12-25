export const PATHS = {
    home: "/",
    explore: "/explore",
    destination: "/destinations/:slug",
    assistant: "/assistant",
    login: "/login",
    register: "/register",
    dashboard: "/dashboard",
};
export const destinationPath = (slug) => `/destinations/${encodeURIComponent(slug)}`;
