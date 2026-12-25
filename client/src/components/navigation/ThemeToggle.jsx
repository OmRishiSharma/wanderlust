import { useState } from "react";
import Icon from "../ui/Icon.jsx";

export default function ThemeToggle() {
    const [theme, setTheme] = useState(() => document.documentElement.getAttribute("data-theme") || "light");
    const next = theme === "dark" ? "light" : "dark";

    function toggle() {
        document.documentElement.setAttribute("data-theme", next);
        try {
            localStorage.setItem("theme", next);
        } catch {
            /* storage blocked: the choice lasts for this page */
        }
        setTheme(next);
    }

    return (
        <button type="button" className="icon-btn" onClick={toggle} aria-label={`Switch to ${next} theme`}>
            <Icon name={theme === "dark" ? "sun" : "moon"} />
        </button>
    );
}
