// Applies the saved theme before first paint. A file, not inline: the CSP forbids inline scripts.
// Shares localStorage "theme" with the server-rendered pages.
(function () {
    var saved = null;
    try {
        saved = localStorage.getItem("theme");
    } catch (e) {
        /* storage blocked */
    }
    var dark = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
})();
