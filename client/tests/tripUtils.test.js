import { describe, expect, it } from "vitest";
import { clashes, duration } from "../src/features/trips/tripUtils.js";

const at = (id, startTime, durationMinutes) => ({ id, title: id, startTime, durationMinutes });

describe("trip helpers", () => {
    it("writes durations in hours and minutes", () => {
        expect([duration(0), duration(45), duration(120), duration(150)]).toEqual(["", "45 min", "2 h", "2 h 30 min"]);
    });

    it("flags only activities whose times overlap", () => {
        expect(clashes([at("a", "09:00", 120), at("b", "10:00", 60)])).toEqual({ a: "b", b: "a" });
        expect(clashes([at("a", "09:00", 60), at("b", "10:00", 60), at("c", "", 600)])).toEqual({});
    });
});
