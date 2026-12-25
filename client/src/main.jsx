import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import ErrorBoundary from "./components/common/ErrorBoundary.jsx";
import { AuthProvider } from "./features/auth/AuthProvider.jsx";
import AppRoutes from "./routes/AppRoutes.jsx";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/pages.css";
import { reportVitals } from "./services/vitals.js";

if (import.meta.env.PROD) reportVitals();

createRoot(document.getElementById("root")).render(
    <StrictMode>
        <ErrorBoundary>
            <BrowserRouter basename="/app">
                <AuthProvider>
                    <AppRoutes />
                </AuthProvider>
            </BrowserRouter>
        </ErrorBoundary>
    </StrictMode>
);
