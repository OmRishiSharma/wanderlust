import { lazy } from "react";
import { Route, Routes } from "react-router";
import { PATHS } from "../constants/paths.js";
import RootLayout from "../layouts/RootLayout.jsx";
import DashboardPage from "../pages/DashboardPage.jsx";
import ExplorePage from "../pages/ExplorePage.jsx";
import HomePage from "../pages/HomePage.jsx";
import LoginPage from "../pages/LoginPage.jsx";
import NotFoundPage from "../pages/NotFoundPage.jsx";
import RegisterPage from "../pages/RegisterPage.jsx";
import RequireAuth from "./RequireAuth.jsx";

// The two map screens carry Leaflet, so they load on demand.
const AssistantPage = lazy(() => import("../pages/AssistantPage.jsx"));
const DestinationPage = lazy(() => import("../pages/DestinationPage.jsx"));

export default function AppRoutes() {
    return (
        <Routes>
            <Route element={<RootLayout />}>
                <Route path={PATHS.home} element={<HomePage />} />
                <Route path={PATHS.explore} element={<ExplorePage />} />
                <Route path={PATHS.destination} element={<DestinationPage />} />
                <Route path={PATHS.assistant} element={<AssistantPage />} />
                <Route path={PATHS.login} element={<LoginPage />} />
                <Route path={PATHS.register} element={<RegisterPage />} />
                <Route element={<RequireAuth />}>
                    <Route path={PATHS.dashboard} element={<DashboardPage />} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
            </Route>
        </Routes>
    );
}
