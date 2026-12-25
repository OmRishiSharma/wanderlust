export const TYPES = { sight: "Sight", food: "Food", transport: "Transport", stay: "Stay", activity: "Activity", other: "Other" };

export const dayLabel = (iso) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso));

export function duration(minutes) {
    if (!minutes) return "";
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(" ");
}

const startOf = (a) => Number(a.startTime.slice(0, 2)) * 60 + Number(a.startTime.slice(3));

// id -> title of another timed activity it runs into.
export function clashes(activities) {
    const timed = activities.filter((a) => a.startTime);
    const found = {};
    for (const a of timed) {
        const other = timed.find(
            (b) => b !== a && startOf(a) < startOf(b) + (b.durationMinutes || 0) && startOf(b) < startOf(a) + (a.durationMinutes || 0)
        );
        if (other) found[a.id] = other.title;
    }
    return found;
}

export const shareLink = (token) => `${window.location.origin}/app/shared/${token}`;
