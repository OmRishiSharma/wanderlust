const js = require("@eslint/js");
const globals = require("globals");
const reactHooks = require("eslint-plugin-react-hooks");

const unused = ["error", { args: "none", caughtErrors: "none", ignoreRestSiblings: true }];

module.exports = [
    { ignores: ["**/coverage/**", "**/node_modules/", "**/dist/", "_legacy/", "server/public/vendor/", "test-results/", "playwright-report/"] },
    js.configs.recommended,
    { rules: { "no-unused-vars": unused } },
    {
        files: ["server/**/*.js", "api/**/*.js", "e2e/**/*.js", "*.js"],
        languageOptions: { sourceType: "commonjs", globals: globals.node },
    },
    { files: ["client/vite.config.js"], languageOptions: { globals: globals.node } },
    // Playwright runs some callbacks inside the browser
    { files: ["e2e/**/*.js"], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
    {
        files: ["server/public/js/**/*.js"],
        languageOptions: { sourceType: "script", globals: { ...globals.browser, L: "readonly", Wanderlust: "readonly" } },
    },
    { files: ["server/public/js/firebase-auth.js"], languageOptions: { sourceType: "module" } },
    {
        files: ["client/**/*.{js,jsx}"],
        languageOptions: { sourceType: "module", globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
        plugins: { "react-hooks": reactHooks },
        rules: { "react-hooks/rules-of-hooks": "error", "react-hooks/exhaustive-deps": "error" },
    },
];
