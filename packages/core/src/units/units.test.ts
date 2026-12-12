import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatKm,
  formatPace,
  kilometres,
  metres,
  paceOf,
  seconds,
  secondsPerKm,
} from "./units";

describe("units", () => {
  it("rejects negative or non-finite values", () => {
    expect(() => metres(-1)).toThrow(RangeError);
    expect(() => seconds(Number.NaN)).toThrow(RangeError);
    expect(() => secondsPerKm(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("computes pace from SI values", () => {
    expect(paceOf(kilometres(21.0975), seconds(87 * 60))).toBeCloseTo(247.42, 2);
    expect(paceOf(metres(0), seconds(60))).toBeUndefined();
  });

  it("formats for display in kilometres", () => {
    expect(formatKm(metres(12345))).toBe("12.3 km");
    expect(formatPace(secondsPerKm(247))).toBe("4:07 /km");
    expect(formatPace(secondsPerKm(59.6))).toBe("1:00 /km");
    expect(formatDuration(seconds(45 * 60 + 12))).toBe("45:12");
    expect(formatDuration(seconds(87 * 60))).toBe("1:27:00");
  });
});
