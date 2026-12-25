// Basic mode, used when no AI model is configured or it cannot be reached. Everything here
// comes from the destination catalogue by fixed rules, and says so.
const { MAX_DAYS } = require("../trips/trips.validation");

const PACES = { relaxed: 2, balanced: 3, full: 4 };
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const TIMES = ["09:00", "12:30", "15:30", "18:00"];

function parsePrompt(text, destinations) {
    const t = text.toLowerCase();
    const named = destinations
        .filter((d) => t.includes(d.name.toLowerCase()))
        .sort((a, b) => t.indexOf(a.name.toLowerCase()) - t.indexOf(b.name.toLowerCase()));
    const count = t.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]*(?:[a-z]+[\s-]+)?(day|night)/);
    let days = count ? WORDS[count[1]] || Number(count[1]) : /\bweekend\b/.test(t) ? 2 : /\bweek\b/.test(t) ? 7 : null;
    if (days !== null) days = Math.min(MAX_DAYS, Math.max(1, days));
    const pace = /relax|slow|easy|chill/.test(t) ? "relaxed" : /packed|full|busy/.test(t) ? "full" : null;
    return { places: named, place: named[0] || destinations.find((d) => t.includes(d.country.toLowerCase())) || null, days, pace };
}

const distance = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Infinity);
const coords = (a) => a.geometry?.coordinates;

// Nearest next stop first, then spread over the days without repeating one.
function outline(attractions, days, pace) {
    const left = [...attractions];
    const route = left.splice(0, 1);
    while (left.length) {
        const from = coords(route[route.length - 1]);
        let best = 0;
        left.forEach((a, i) => {
            if (distance(from, coords(a)) < distance(from, coords(left[best]))) best = i;
        });
        route.push(...left.splice(best, 1));
    }
    const perDay = Math.min(PACES[pace] || PACES.balanced, Math.max(1, Math.ceil(route.length / days)));
    return Array.from({ length: days }, (_, i) => ({
        number: i + 1,
        title: "",
        activities: route.slice(i * perDay, (i + 1) * perDay).map((a, j) => ({
            title: a.name,
            type: "sight",
            startTime: TIMES[j] || "",
            durationMinutes: 120,
            cost: null,
            notes: a.note || "",
            placeName: a.name,
        })),
    }));
}

function packingList(place, month, days) {
    const tags = place?.tags || [];
    const list = [
        { category: "Essentials", items: ["Passport or ID", "Tickets and booking confirmations", "Phone charger and power bank", "Medicines you take", "Payment cards and some cash"] },
        { category: "Clothes", items: [`${Math.min(days + 1, 7)} sets of underwear and socks`, "Comfortable walking shoes", "Sleepwear"] },
    ];
    if (tags.includes("mountain")) list.push({ category: "Mountains", items: ["Warm layers", "Waterproof jacket", "Sturdy shoes", "Sunscreen"] });
    if (tags.includes("beach")) list.push({ category: "Beach", items: ["Swimwear", "Sunscreen", "Sandals", "Sunglasses"] });
    if (tags.includes("culture")) list.push({ category: "Sightseeing", items: ["Clothes that cover shoulders and knees", "Small day bag", "Refillable bottle"] });
    if (month && place && !place.bestMonths.includes(month)) list.push({ category: "Off season", items: ["Umbrella or rain cover", "An extra warm or light layer"] });
    return list;
}

function budgetFor(place, days, travellers, convert) {
    const items = place.expenses?.length
        ? place.expenses.map((e) => ({ category: e.category || e.label, amount: e.amount }))
        : [{ category: "Daily costs", amount: place.avgDailyCost }];
    return { items: items.map((i) => ({ category: i.category, amount: Math.round(convert(i.amount * days * travellers, place.currency)), note: `${days} day(s), ${travellers} traveller(s)` })) };
}

function compare(places, convert, money) {
    const row = (aspect, pick) => ({ aspect, values: places.map(pick) });
    return {
        places: places.map((p) => p.name),
        rows: [
            row("Country", (p) => p.country),
            row("Daily cost, one person", (p) => money(Math.round(convert(p.avgDailyCost, p.currency)))),
            row("Good months", (p) => p.bestMonths.map((m) => new Date(Date.UTC(2000, m - 1, 1)).toLocaleString("en", { month: "short", timeZone: "UTC" })).join(", ")),
            row("Known for", (p) => p.tags.join(", ")),
            row("Highlights", (p) => p.attractions.slice(0, 3).map((a) => a.name).join(", ")),
        ],
        verdict: "",
    };
}

const NOTICE = "Basic mode: I can outline, budget, pack and compare from the destination guide.";

function basicReply(message, { destinations, trip, preferences, currency, convert }) {
    const t = message.toLowerCase();
    const asked = parsePrompt(message, destinations);
    const tripPlace = trip && destinations.find((d) => d.name === trip.destination);
    const place = asked.place || tripPlace;
    const days = asked.days || trip?.dayCount || 3;
    const travellers = trip?.travellers || 1;
    const out = (reply, kind, block) => ({ reply: `${reply} ${NOTICE}`, data: kind ? { kind, [kind]: block } : null });
    const names = () => `Places I know: ${destinations.map((d) => d.name).join(", ")}.`;

    if (/compare|\bvs\b|versus|\bor\b/.test(t) && asked.places.length >= 2) {
        const money = (n) => `${currency} ${n.toLocaleString("en-IN")}`;
        return out("Here they are side by side.", "comparison", compare(asked.places.slice(0, 4), convert, money));
    }
    if (/\bpack/.test(t)) {
        const month = trip ? Number(trip.startDate.slice(5, 7)) : null;
        return out("Here is a starting packing list.", "packing", packingList(place, month, days));
    }
    if (/budget|cost|expens|how much/.test(t)) {
        if (!place) return out(`Which place should I estimate? ${names()}`);
        return out(`A rough estimate for ${place.name}, without flights.`, "budget", budgetFor(place, days, travellers, convert));
    }
    if (trip && /change|replace|swap|add|remove|move|more|less/.test(t)) {
        return out("I can't rewrite your trip without the AI model. You can edit it in the trip planner.");
    }
    if (/suggest|recommend|where (should|can|to)|ideas?\b/.test(t) && !asked.days) {
        const wanted = destinations.filter((d) => d.tags.some((tag) => t.includes(tag) || preferences.interests?.includes(tag)));
        const picks = (wanted.length ? wanted : destinations).slice(0, 4);
        return out("These could suit you.", "suggestions", picks.map((d) => ({ name: d.name, country: d.country, why: d.tags.join(", ") })));
    }
    if (place && (asked.days || asked.pace || /plan|itinerary|trip|days?\b/.test(t))) {
        const plan = { title: `${days} days in ${place.name}`, destination: place.name, days: outline(place.attractions, days, asked.pace || preferences.pace) };
        return out(`Here is a ${days}-day outline for ${place.name} from its listed highlights.`, "plan", plan);
    }
    if (place?.travelTips?.length) return out(`Tips for ${place.name}: ${place.travelTips.join(" ")}`);
    return out(`Tell me a place and how many days. ${names()}`);
}

module.exports = { basicReply, parsePrompt, outline };
