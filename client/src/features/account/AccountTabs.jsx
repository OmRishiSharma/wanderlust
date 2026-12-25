import { NavLink } from "react-router";
import { PATHS } from "../../constants/paths.js";

export default function AccountTabs() {
    return (
        <nav className="tabs" aria-label="Account">
            <NavLink to={PATHS.profile}>Profile and preferences</NavLink>
            <NavLink to={PATHS.settings}>Account settings</NavLink>
        </nav>
    );
}
