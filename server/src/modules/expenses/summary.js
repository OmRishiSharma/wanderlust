// The sums behind the budget screen: totals, categories, days, warnings and who owes whom.
// Pure functions over plain data, in the trip's currency.
const DAY = 86400000;
const round = (n) => Math.round(n * 100) / 100;

function totals(expenses, categories) {
    const spent = Object.fromEntries(categories.map((c) => [c, 0]));
    for (const e of expenses) spent[e.category] += e.value;
    for (const c of categories) spent[c] = round(spent[c]);
    return spent;
}

// One entry for every day of the trip (also days with nothing), plus any day outside it.
function byDay(expenses, startDate, endDate) {
    const days = new Map();
    for (let t = Date.parse(startDate); t <= Date.parse(endDate); t += DAY) days.set(new Date(t).toISOString().slice(0, 10), 0);
    for (const e of expenses) days.set(e.spentOn, (days.get(e.spentOn) || 0) + e.value);
    return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, total]) => ({ date, total: round(total), inTrip: date >= startDate && date <= endDate }));
}

function warnings({ budget, spent, categories, byCategory, planned, startDate, endDate, expenses, today }) {
    const list = [];
    const add = (level, message) => list.push({ level, message });
    const names = { transport: "Transport", stay: "Accommodation", food: "Food", activity: "Activities", shopping: "Shopping", other: "Miscellaneous" };

    if (budget) {
        if (spent > budget) add("over", "You have spent more than the trip budget.");
        else if (spent >= budget * 0.8) add("near", `You have used ${Math.round((spent / budget) * 100)}% of the trip budget.`);
        if (planned > budget) add("near", "The costs in your itinerary add up to more than the budget.");
    }
    for (const [key, limit] of Object.entries(categories)) {
        if (!limit) continue;
        if (byCategory[key] > limit) add("over", `${names[key]} is over its budget.`);
        else if (byCategory[key] >= limit * 0.8) add("near", `${names[key]} has used ${Math.round((byCategory[key] / limit) * 100)}% of its budget.`);
    }
    // Pace, while travelling: what was spent on days of the trip, carried on to the end.
    // Bookings paid in advance are left out so that they do not look like daily spending.
    if (budget && today >= startDate && today < endDate) {
        const length = (Date.parse(endDate) - Date.parse(startDate)) / DAY + 1;
        const elapsed = (Date.parse(today) - Date.parse(startDate)) / DAY + 1;
        const during = expenses.filter((e) => e.spentOn >= startDate).reduce((n, e) => n + e.value, 0);
        const projected = spent - during + (during / elapsed) * length;
        if (projected > budget && spent <= budget) add("near", "At this pace you will go over the budget before the trip ends.");
    }
    return list;
}

// Equal shares, worked in hundredths so that nothing is lost to rounding, then the fewest
// simple payments that settle everyone.
function split(expenses, people) {
    const ids = people.map((p) => p.id);
    const paid = Object.fromEntries(ids.map((id) => [id, 0]));
    const share = { ...paid };
    let unassigned = 0;
    for (const e of expenses) {
        const cents = Math.round(e.value * 100);
        if (!(e.paidBy in paid)) {
            unassigned++;
            continue;
        }
        const among = e.splitBetween.filter((id) => id in share);
        const sharers = among.length ? among : ids;
        paid[e.paidBy] += cents;
        sharers.forEach((id, i) => (share[id] += Math.floor(cents / sharers.length) + (i < cents % sharers.length ? 1 : 0)));
    }
    const balances = people.map((p) => ({ id: p.id, name: p.name, paid: paid[p.id] / 100, share: share[p.id] / 100, balance: (paid[p.id] - share[p.id]) / 100 }));

    const owing = balances.map((b) => ({ id: b.id, left: Math.round(-b.balance * 100) })).filter((b) => b.left > 0);
    const owed = balances.map((b) => ({ id: b.id, left: Math.round(b.balance * 100) })).filter((b) => b.left > 0);
    const payments = [];
    while (owing.length && owed.length) {
        owing.sort((a, b) => b.left - a.left);
        owed.sort((a, b) => b.left - a.left);
        const amount = Math.min(owing[0].left, owed[0].left);
        payments.push({ from: owing[0].id, to: owed[0].id, amount: amount / 100 });
        owing[0].left -= amount;
        owed[0].left -= amount;
        if (!owing[0].left) owing.shift();
        if (!owed[0].left) owed.shift();
    }
    return { balances, payments, unassigned };
}

module.exports = { totals, byDay, warnings, split, round };
