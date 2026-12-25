import { expect, test } from "vitest";
import { buildPlan, parsePrompt } from "../src/features/ai-assistant/planner.js";
import { monthRanges } from "../src/utils/format.js";

const places = [
    { slug: "kyoto", name: "Kyoto", country: "Japan" },
    { slug: "goa", name: "Goa", country: "India" },
];
const stop = (name, x) => ({ name, coordinates: [x, 0] });

test("reads place, length and pace from a message", () => {
    expect(parsePrompt("4 relaxed days in Kyoto", places)).toEqual({ slug: "kyoto", days: 4, pace: "relaxed" });
    expect(parsePrompt("a weekend in india", places)).toEqual({ slug: "goa", days: 2, pace: null });
    expect(parsePrompt("40 days", places)).toEqual({ slug: null, days: 10, pace: null });
});

test("plans nearby stops together and never repeats one", () => {
    const plan = buildPlan([stop("a", 0), stop("far", 9), stop("b", 1)], 3, "relaxed");
    expect(plan.map((d) => d.stops.map((s) => s.name))).toEqual([["a"], ["b"], ["far"]]);
    expect(buildPlan([stop("a", 0)], 2).map((d) => d.stops.length)).toEqual([1, 0]);
});

test("describes seasons, including one that wraps the new year", () => {
    expect(monthRanges([11, 12, 1, 2])).toBe("Nov to Feb");
    expect(monthRanges([3, 4, 10])).toBe("Mar to Apr, Oct");
});
