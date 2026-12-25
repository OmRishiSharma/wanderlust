// The WanderAI preview: a rule-based outline built from a destination's listed attractions.
// The real model arrives in Phase 7; nothing here calls an AI service.
export const PACES = { relaxed: 2, balanced: 3, full: 4 };
export const MAX_DAYS = 10;
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

export function parsePrompt(text, destinations) {
    const t = text.toLowerCase();
    const found = destinations.find((d) => t.includes(d.name.toLowerCase())) || destinations.find((d) => t.includes(d.country.toLowerCase()));
    const count = t.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]*(?:[a-z]+[\s-]+)?(day|night)/);
    let days = count ? WORDS[count[1]] || Number(count[1]) : /\bweekend\b/.test(t) ? 2 : /\bweek\b/.test(t) ? 7 : null;
    if (days !== null) days = Math.min(MAX_DAYS, Math.max(1, days));
    const pace = /relax|slow|easy|chill/.test(t) ? "relaxed" : /packed|full|busy|everything/.test(t) ? "full" : /balanced/.test(t) ? "balanced" : null;
    return { slug: found ? found.slug : null, days, pace };
}

const distance = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Infinity);

// Orders stops so each is the nearest remaining one to the last, then fills the days.
export function buildPlan(attractions, days, pace = "balanced") {
    const left = [...attractions];
    const route = left.splice(0, 1);
    while (left.length) {
        const from = route[route.length - 1].coordinates;
        let best = 0;
        left.forEach((a, i) => {
            if (distance(from, a.coordinates) < distance(from, left[best].coordinates)) best = i;
        });
        route.push(...left.splice(best, 1));
    }
    // Spread what there is over the days; never repeat a stop.
    const perDay = Math.min(PACES[pace], Math.ceil(route.length / days));
    return Array.from({ length: days }, (_, i) => ({ day: i + 1, stops: route.slice(i * perDay, (i + 1) * perDay) }));
}

export const SUGGESTIONS = ["4 relaxed days in Kyoto", "A weekend in Jaipur", "A week in Iceland"];
