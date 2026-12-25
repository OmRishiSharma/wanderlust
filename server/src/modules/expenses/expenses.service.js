// Budgets and expenses of one trip. Every call starts by finding the trip for the
// signed-in user with the role it needs, like the rest of trip management.
const Expense = require("./expense.model");
const Receipt = require("./receipt.model");
const ItineraryDay = require("../itinerary/itineraryDay.model");
const { findFor } = require("../trips/access");
const currency = require("../../services/currency");
const { sniff } = require("../../services/storage");
const ExpressError = require("../../utils/ExpressError");
const { totals, byDay, warnings, split, round } = require("./summary");
const toCsv = require("./csv");
const advice = require("./advice");

const { CATEGORIES } = Expense;
const MAX_EXPENSES = 500; // per trip
const MAX_RECEIPT_BYTES = 3 * 1024 * 1024;
const MAX_STORED_BYTES = 50 * 1024 * 1024; // of receipts per traveller

const iso = (d) => d.toISOString().slice(0, 10);
const codeOf = (trip) => trip.budget?.currency || "INR";
const inTripCurrency = (e, code) => round(e.baseCurrency === code ? e.baseAmount : currency.convert(e.baseAmount, e.baseCurrency, code, currency.state.all));

const toExpense = (e, code) => ({
    id: String(e._id),
    title: e.title,
    amount: e.amount,
    currency: e.currency,
    value: inTripCurrency(e, code), // in the trip's currency
    category: e.category,
    spentOn: iso(e.spentOn),
    method: e.method,
    notes: e.notes || "",
    paidBy: e.paidBy ? String(e.paidBy) : "",
    splitBetween: e.splitBetween.map(String),
    receipt: e.receipt?.type ? { type: e.receipt.type, size: e.receipt.size } : null,
});

async function load(trip) {
    await currency.ensureRates();
    const code = codeOf(trip);
    const rows = await Expense.find({ trip: trip._id }).sort({ spentOn: -1, createdAt: -1 }).lean();
    return rows.map((e) => toExpense(e, code));
}

// Everything the budget screen shows.
async function view(trip) {
    const expenses = await load(trip);
    const code = codeOf(trip);
    const days = await ItineraryDay.find({ trip: trip._id }).lean();
    const planned = round(
        days.flatMap((d) => d.activities).reduce((n, a) => n + (a.cost?.amount ? currency.convert(a.cost.amount, a.cost.currency || code, code, currency.state.all) : 0), 0)
    );
    const categories = Object.fromEntries(CATEGORIES.map((c) => [c, trip.categoryBudgets?.[c] ?? null]));
    const allocated = round(Object.values(categories).reduce((n, v) => n + (v || 0), 0));
    const overall = trip.budget?.amount ?? null;
    const budget = overall ?? (allocated || null); // without an overall figure, the categories add up to one
    const byCategory = totals(expenses, CATEGORIES);
    const spent = round(expenses.reduce((n, e) => n + e.value, 0));
    const startDate = iso(trip.startDate);
    const endDate = iso(trip.endDate);
    const people = (trip.people || []).map((p) => ({ id: String(p._id), name: p.name }));
    return {
        trip: { id: String(trip._id), title: trip.title, destination: trip.place || "", startDate, endDate, travellers: trip.travellers, currency: code },
        role: trip.$locals.role,
        ratesUpdatedAt: currency.state.updatedAt,
        budget: { total: budget, overall, allocated, categories },
        spent,
        remaining: budget === null ? null : round(budget - spent),
        used: budget ? Math.round((spent / budget) * 100) : null,
        planned,
        perTraveller: { spent: round(spent / trip.travellers), budget: budget === null ? null : round(budget / trip.travellers) },
        byCategory,
        daily: byDay(expenses, startDate, endDate),
        warnings: warnings({ budget, spent, categories, byCategory, planned, startDate, endDate, expenses, today: iso(new Date()) }),
        people,
        split: people.length > 1 ? split(expenses, people) : null,
        expenses,
    };
}

const find = async (tripId, userId) => view(await findFor(tripId, userId, "viewer"));

const blank = (v) => (v === "" || v === null ? undefined : v);

async function setBudget(tripId, userId, { total, categories }) {
    const trip = await findFor(tripId, userId, "editor");
    trip.budget.amount = blank(total);
    trip.categoryBudgets = Object.fromEntries(CATEGORIES.map((c) => [c, blank(categories[c])]));
    await trip.save();
    return view(trip);
}

// The list of people is sent whole. Someone who appears in an expense cannot be removed.
async function setPeople(tripId, userId, { people }) {
    const trip = await findFor(tripId, userId, "editor");
    const names = people.map((p) => p.name.toLowerCase());
    if (new Set(names).size !== names.length) throw new ExpressError(400, "Give everyone a different name.");
    const known = new Set((trip.people || []).map((p) => String(p._id)));
    const kept = new Set(people.map((p) => p.id).filter((id) => known.has(id)));
    const removed = [...known].filter((id) => !kept.has(id));
    if (removed.length && (await Expense.exists({ trip: trip._id, $or: [{ paidBy: { $in: removed } }, { splitBetween: { $in: removed } }] }))) {
        throw new ExpressError(409, "Someone you removed still appears in an expense. Change those expenses first.");
    }
    const linked = new Map((trip.people || []).map((p) => [String(p._id), p.user]));
    trip.people = people.map((p) => (kept.has(p.id) ? { _id: p.id, name: p.name, user: linked.get(p.id) } : { name: p.name }));
    await trip.save();
    return view(trip);
}

// Writes the sent fields onto an expense and keeps its value in the trip's currency right.
async function apply(expense, trip, data) {
    for (const key of ["title", "category", "method"]) if (data[key] !== undefined) expense[key] = data[key];
    if (data.notes !== undefined) expense.notes = blank(data.notes);
    if (data.spentOn !== undefined) {
        const date = new Date(`${data.spentOn}T00:00:00Z`);
        if (Number.isNaN(date.getTime()) || iso(date) !== data.spentOn) throw new ExpressError(400, "That date does not exist.");
        expense.spentOn = date;
    }
    const ids = new Set((trip.people || []).map((p) => String(p._id)));
    const person = (id) => {
        if (!ids.has(id)) throw new ExpressError(400, "That person is not on this trip.");
        return id;
    };
    if (data.paidBy !== undefined) expense.paidBy = data.paidBy ? person(data.paidBy) : undefined;
    if (data.splitBetween !== undefined) expense.splitBetween = data.splitBetween.map(person);

    // the rate is taken again only when the money itself changes
    const code = codeOf(trip);
    const changed = (data.amount !== undefined && data.amount !== expense.amount) || (data.currency !== undefined && data.currency !== expense.currency);
    if (changed) {
        expense.amount = data.amount ?? expense.amount;
        expense.currency = data.currency ?? expense.currency;
        await currency.ensureRates();
        expense.baseAmount = expense.currency === code ? expense.amount : round(currency.quote(expense.currency, code, expense.amount).converted);
        expense.baseCurrency = code;
    }
}

async function findExpense(tripId, expenseId) {
    const expense = await Expense.findOne({ _id: expenseId, trip: tripId });
    if (!expense) throw new ExpressError(404, "That expense does not exist.");
    return expense;
}

async function add(tripId, userId, data) {
    const trip = await findFor(tripId, userId, "editor");
    if ((await Expense.countDocuments({ trip: trip._id })) >= MAX_EXPENSES) throw new ExpressError(409, `A trip can hold up to ${MAX_EXPENSES} expenses.`);
    const expense = new Expense({ trip: trip._id });
    await apply(expense, trip, { currency: codeOf(trip), ...data });
    await expense.save();
    return { ...(await view(trip)), savedId: String(expense._id) };
}

async function update(tripId, userId, expenseId, data) {
    const trip = await findFor(tripId, userId, "editor");
    const expense = await findExpense(trip._id, expenseId);
    await apply(expense, trip, data);
    await expense.save();
    return view(trip);
}

async function remove(tripId, userId, expenseId) {
    const trip = await findFor(tripId, userId, "editor");
    const expense = await findExpense(trip._id, expenseId);
    await Receipt.deleteOne({ expense: expense._id });
    await expense.deleteOne();
    return view(trip);
}

// ---- receipts -----------------------------------------------------------------------------------

// The type comes from the file's own first bytes, never from what the browser claims.
const typeOf = (buffer) => (buffer.subarray(0, 5).toString("ascii") === "%PDF-" ? "application/pdf" : sniff(buffer));

async function attach(tripId, userId, expenseId, file) {
    const trip = await findFor(tripId, userId, "editor");
    const expense = await findExpense(trip._id, expenseId);
    if (!file) throw new ExpressError(400, "Choose a receipt to attach.");
    const type = typeOf(file.buffer);
    if (!type) throw new ExpressError(400, "Attach a photo (JPG, PNG, WebP, GIF) or a PDF.");
    const [used] = await Receipt.aggregate([{ $match: { owner: trip.owner, expense: { $ne: expense._id } } }, { $group: { _id: null, bytes: { $sum: "$size" } } }]);
    if ((used?.bytes || 0) + file.size > MAX_STORED_BYTES) throw new ExpressError(409, "Your receipt storage is full. Delete some old receipts first.");
    await Receipt.updateOne({ expense: expense._id }, { trip: trip._id, owner: trip.owner, type, size: file.size, data: file.buffer }, { upsert: true });
    expense.receipt = { type, size: file.size };
    await expense.save();
    return view(trip);
}

async function receipt(tripId, userId, expenseId) {
    const trip = await findFor(tripId, userId, "viewer");
    const found = await Receipt.findOne({ expense: expenseId, trip: trip._id });
    if (!found) throw new ExpressError(404, "That expense has no receipt.");
    return found;
}

async function detach(tripId, userId, expenseId) {
    const trip = await findFor(tripId, userId, "editor");
    const expense = await findExpense(trip._id, expenseId);
    await Receipt.deleteOne({ expense: expense._id });
    expense.receipt = undefined;
    await expense.save();
    return view(trip);
}

// ---- report and advice ---------------------------------------------------------------------------

async function report(tripId, userId) {
    const trip = await findFor(tripId, userId, "viewer");
    const data = await view(trip);
    const name = new Map(data.people.map((p) => [p.id, p.name]));
    const code = data.trip.currency;
    const rows = [["Date", "Title", "Category", "Amount", "Currency", `Amount in ${code}`, "Payment method", "Paid by", "Split between", "Notes"]];
    for (const e of [...data.expenses].reverse()) {
        const between = e.splitBetween.length ? e.splitBetween.map((id) => name.get(id)).join("; ") : data.people.length ? "Everyone" : "";
        rows.push([e.spentOn, e.title, e.category, e.amount, e.currency, e.value, e.method, name.get(e.paidBy) || "", between, e.notes]);
    }
    rows.push([], ["", "Total spent", "", "", "", data.spent]);
    if (data.budget.total !== null) rows.push(["", "Budget", "", "", "", data.budget.total], ["", "Remaining", "", "", "", data.remaining]);
    const slug = trip.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "trip";
    return { filename: `${slug}-expenses.csv`, csv: toCsv(rows) };
}

async function recommend(tripId, userId) {
    const trip = await findFor(tripId, userId, "viewer");
    const expenses = await load(trip);
    return advice.recommend(userId, { trip, spent: totals(expenses, CATEGORIES) });
}

module.exports = { find, setBudget, setPeople, add, update, remove, attach, receipt, detach, report, recommend, MAX_RECEIPT_BYTES };
