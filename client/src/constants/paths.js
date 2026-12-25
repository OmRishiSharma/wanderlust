export const PATHS = {
    home: "/",
    explore: "/explore",
    destination: "/destinations/:slug",
    assistant: "/assistant",
    login: "/login",
    register: "/register",
    dashboard: "/dashboard",
    profile: "/profile",
    settings: "/settings",
    admin: "/admin",
    tools: "/tools",
    community: "/community",
    post: "/community/:id",
    traveller: "/travellers/:username",
    trips: "/trips",
    newTrip: "/trips/new",
    trip: "/trips/:id",
    budget: "/trips/:id/budget",
    shared: "/shared/:token",
    forgot: "/forgot",
    reset: "/reset/:token",
    verify: "/verify/:token",
};
export const destinationPath = (slug) => `/destinations/${encodeURIComponent(slug)}`;
export const budgetPath = (id) => `/trips/${encodeURIComponent(id)}/budget`;
export const postPath = (id) => `/community/${encodeURIComponent(id)}`;
export const travellerPath = (name) => `/travellers/${encodeURIComponent(name)}`;
export const tripPath = (id) => `/trips/${encodeURIComponent(id)}`;
