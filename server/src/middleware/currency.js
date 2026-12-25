// Installs res.locals.money(amount, fromCurrency) that converts to the visitor's chosen
// currency (cookie "cur"), plus the list of currencies for the switcher.
const currency = require("../services/currency");

module.exports = async function currencyMiddleware(req, res, next) {
    try {
        await currency.ensureRates();
    } catch {
        /* fall back to built-in rates */
    }
    const selected = currency.currencyFromRequest(req);
    res.locals.currency = selected;
    res.locals.currencies = currency.SUPPORTED;
    res.locals.currencySymbols = currency.SYMBOLS;
    res.locals.ratesInfo = { source: currency.state.source };
    // money(100, "INR") -> "$1" when the visitor selected USD
    res.locals.money = (amount, from = "INR") => currency.format(currency.convert(amount, from, selected), selected);
    // convertNum(amount, "INR") -> number in the selected currency (for client-side price maths)
    res.locals.convertNum = (amount, from = "INR") => Math.round(currency.convert(amount, from, selected) * 100) / 100;
    res.locals.currencyLocale = currency.LOCALES[selected];
    // moneyIn(amount, "INR") formats in the original currency, no conversion (e.g. a booking's own total)
    res.locals.moneyIn = (amount, code = "INR") => currency.format(amount, code);
    next();
};
