import { lazy } from "react";
import { Route, Routes } from "react-router";
import { PATHS } from "../constants/paths.js";
import RootLayout from "../layouts/RootLayout.jsx";
import ExplorePage from "../pages/ExplorePage.jsx";
import HomePage from "../pages/HomePage.jsx";
import LoginPage from "../pages/LoginPage.jsx";
import NotFoundPage from "../pages/NotFoundPage.jsx";
import RegisterPage from "../pages/RegisterPage.jsx";
import RequireAuth from "./RequireAuth.jsx";

// Larger screens that not every visitor needs load on demand.
const DashboardPage = lazy(() => import("../pages/DashboardPage.jsx"));
const ForgotPage = lazy(() => import("../pages/ForgotPage.jsx"));
const ResetPage = lazy(() => import("../pages/ResetPage.jsx"));
const SettingsPage = lazy(() => import("../pages/SettingsPage.jsx"));
const VerifyPage = lazy(() => import("../pages/VerifyPage.jsx"));
const NewTripPage = lazy(() => import("../pages/NewTripPage.jsx"));
const TripsPage = lazy(() => import("../pages/TripsPage.jsx"));
const AdminPage = lazy(() => import("../pages/AdminPage.jsx"));
const ProfilePage = lazy(() => import("../pages/ProfilePage.jsx"));
const SharedTripPage = lazy(() => import("../pages/SharedTripPage.jsx"));
const TripPage = lazy(() => import("../pages/TripPage.jsx"));
const AssistantPage = lazy(() => import("../pages/AssistantPage.jsx"));
const DestinationPage = lazy(() => import("../pages/DestinationPage.jsx"));
const BudgetPage = lazy(() => import("../pages/BudgetPage.jsx"));
const CommunityPage = lazy(() => import("../pages/CommunityPage.jsx"));
const PostPage = lazy(() => import("../pages/PostPage.jsx"));
const TravellerPage = lazy(() => import("../pages/TravellerPage.jsx"));
const ToolsPage = lazy(() => import("../pages/ToolsPage.jsx"));

export default function AppRoutes() {
    return (
        <Routes>
            <Route element={<RootLayout />}>
                <Route path={PATHS.home} element={<HomePage />} />
                <Route path={PATHS.explore} element={<ExplorePage />} />
                <Route path={PATHS.tools} element={<ToolsPage />} />
                <Route path={PATHS.community} element={<CommunityPage />} />
                <Route path={PATHS.post} element={<PostPage />} />
                <Route path={PATHS.traveller} element={<TravellerPage />} />
                <Route path={PATHS.destination} element={<DestinationPage />} />
                <Route path={PATHS.login} element={<LoginPage />} />
                <Route path={PATHS.register} element={<RegisterPage />} />
                <Route element={<RequireAuth />}>
                    <Route path={PATHS.dashboard} element={<DashboardPage />} />
                    <Route path={PATHS.profile} element={<ProfilePage />} />
                    <Route path={PATHS.settings} element={<SettingsPage />} />
                    <Route path={PATHS.trips} element={<TripsPage />} />
                    <Route path={PATHS.newTrip} element={<NewTripPage />} />
                    <Route path={PATHS.trip} element={<TripPage />} />
                    <Route path={PATHS.budget} element={<BudgetPage />} />
                    <Route path={PATHS.assistant} element={<AssistantPage />} />
                </Route>
                <Route element={<RequireAuth role="admin" />}>
                    <Route path={PATHS.admin} element={<AdminPage />} />
                </Route>
                <Route path={PATHS.shared} element={<SharedTripPage />} />
                <Route path={PATHS.forgot} element={<ForgotPage />} />
                <Route path={PATHS.reset} element={<ResetPage />} />
                <Route path={PATHS.verify} element={<VerifyPage />} />
                <Route path="*" element={<NotFoundPage />} />
            </Route>
        </Routes>
    );
}
