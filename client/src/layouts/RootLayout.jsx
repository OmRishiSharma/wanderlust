import { Outlet } from "react-router";
import NavBar from "../components/navigation/NavBar.jsx";

export default function RootLayout() {
    return (
        <>
            <a className="skip-link" href="#main">
                Skip to content
            </a>
            <NavBar />
            <main id="main" className="container">
                <Outlet />
            </main>
        </>
    );
}
