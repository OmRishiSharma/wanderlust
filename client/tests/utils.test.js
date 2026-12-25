import { expect, test } from "vitest";
import { exact, localToday } from "../src/features/budget/budgetUtils.js";
import { travelTime } from "../src/features/maps/routeUtils.js";
import { clashes, duration } from "../src/features/trips/tripUtils.js";
import { date, money, monthRanges, sized } from "../src/utils/format.js";

test("money is written the way its currency is read", () => {
    expect(money(150000)).toBe("₹1,50,000");
    expect(money(1500, "USD")).toBe("$1,500");
    expect(exact(2500, "INR")).toBe("₹2,500.00");
});

test("dates and seasons", () => {
    expect(date("2027-05-10")).toBe("10 May 2027");
    expect(monthRanges([11, 12, 1, 2])).toBe("Nov to Feb");
    expect(monthRanges([3, 4, 10])).toBe("Mar to Apr, Oct");
    expect(monthRanges([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toBe("All year");
    expect(monthRanges()).toBe("");
    expect(localToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test("photo widths are asked only of the host that understands them", () => {
    expect(sized("https://images.unsplash.com/photo-1", 640)).toContain("w=640");
    expect(sized("/uploads/a.png", 640)).toBe("/uploads/a.png");
    expect(sized("", 640)).toBe("");
});

test("durations and overlapping activities", () => {
    expect([duration(0), duration(45), duration(120), duration(135)]).toEqual(["", "45 min", "2 h", "2 h 15 min"]);
    expect(travelTime(0)).toBe("under a minute");
    const at = (id, startTime, durationMinutes) => ({ id, title: id, startTime, durationMinutes });
    expect(clashes([at("a", "09:00", 90), at("b", "10:00", 30), at("c", "12:00", 30), at("d", "", 500)])).toEqual({ a: "b", b: "a" });
});
