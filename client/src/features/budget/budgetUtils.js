export const CATEGORIES = {
    transport: "Transport",
    stay: "Accommodation",
    food: "Food",
    activity: "Activities",
    shopping: "Shopping",
    other: "Miscellaneous",
};
export const METHODS = { cash: "Cash", card: "Card", upi: "UPI", bank: "Bank transfer", wallet: "Wallet", other: "Other" };

// Today in the traveller's own time zone, as yyyy-mm-dd.
export const localToday = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const exact = (amount, currency) => new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency }).format(amount);
