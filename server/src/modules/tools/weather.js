// Current weather and forecast from Open-Meteo (free for non-commercial use, CC BY 4.0).
const config = require("../../config");
const { getJson } = require("../../services/external");
const ExpressError = require("../../utils/ExpressError");

const FORECAST_DAYS = 16;

// WMO weather codes, grouped
const LABELS = [
    [0, "Clear"], [2, "Partly cloudy"], [3, "Overcast"], [48, "Fog"], [57, "Drizzle"], [67, "Rain"],
    [77, "Snow"], [82, "Rain showers"], [86, "Snow showers"], [99, "Thunderstorm"],
];
const label = (code) => (LABELS.find(([max]) => code <= max) || [0, "Unknown"])[1];
const round = (n) => (typeof n === "number" ? Math.round(n) : null);

// Advice for one day of the forecast, most important first.
function dayTips(day) {
    const tips = [];
    if (day.code >= 95) tips.push("Thunderstorms are possible: avoid exposed viewpoints and water.");
    else if (day.code >= 71 && day.code <= 86 && day.code !== 80 && day.code !== 81 && day.code !== 82) tips.push("Snow is expected: check that roads are open and wear warm, gripping shoes.");
    else if (day.rainChance >= 60) tips.push("Rain is likely: keep indoor sights for this day and carry a rain jacket.");
    if (day.max >= 35) tips.push("Very hot: plan outdoor visits for the morning or evening and carry water.");
    if (day.min <= 5) tips.push("Cold: pack warm layers.");
    if (day.uv >= 8) tips.push("Strong sun: use sunscreen and a hat.");
    return tips;
}

async function forecast(lat, lng) {
    const query = new URLSearchParams({
        latitude: lat.toFixed(2),
        longitude: lng.toFixed(2),
        current: "temperature_2m,apparent_temperature,weather_code,precipitation,wind_speed_10m",
        daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max",
        timezone: "auto",
        forecast_days: String(FORECAST_DAYS),
    });
    const data = await getJson(`${config.travel.weatherUrl}/v1/forecast?${query}`, { label: "The weather service", ttlMs: 30 * 60 * 1000 });
    if (!data.current || !data.daily) throw new ExpressError(502, "The weather service sent no forecast for this place.");
    const { current: c, daily: d } = data;
    const days = d.time.map((date, i) => {
        const day = {
            date,
            code: d.weather_code[i],
            label: label(d.weather_code[i]),
            max: round(d.temperature_2m_max[i]),
            min: round(d.temperature_2m_min[i]),
            rainChance: round(d.precipitation_probability_max[i]),
            uv: round(d.uv_index_max[i]),
        };
        return { ...day, tips: dayTips(day) };
    });
    return {
        current: {
            temperature: round(c.temperature_2m),
            feelsLike: round(c.apparent_temperature),
            label: label(c.weather_code),
            precipitationMm: c.precipitation,
            windKmh: round(c.wind_speed_10m),
            time: c.time, // local time at the place
        },
        days,
    };
}

module.exports = { forecast, dayTips, FORECAST_DAYS };
