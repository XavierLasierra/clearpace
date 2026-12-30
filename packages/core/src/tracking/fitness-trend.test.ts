import { describe, expect, it } from "vitest";
import { activity } from "../testing/fixtures";
import type { ActivityNote } from "../vault/schema";
import { addDays } from "./dates";
import { fitnessTrend } from "./fitness-trend";

const FIRST = "2026-10-01";
const run = (date: string, changes: Partial<ActivityNote> = {}): ActivityNote => ({
  ...activity,
  date,
  load: 40,
  ...changes,
});
/** A run every day for `days` days from FIRST. */
const daily = (days: number, load = 40) =>
  Array.from({ length: days }, (_, i) => run(addDays(FIRST, i), { load }));

describe("fitnessTrend", () => {
  it("has nothing to say without runs; strength and later runs do not count", () => {
    expect(fitnessTrend([], FIRST)).toEqual({ kind: "none" });
    const others = [run(FIRST, { sport: "strength" }), run(addDays(FIRST, 1))];
    expect(fitnessTrend(others, FIRST)).toEqual({ kind: "none" });
  });

  it("counts the weeks up to six before it shows a value", () => {
    const at = (day: number) => fitnessTrend([run(FIRST)], addDays(FIRST, day));
    expect(at(0)).toEqual({ kind: "building", week: 1, of: 6 });
    expect(at(8)).toEqual({ kind: "building", week: 2, of: 6 });
    expect(at(41)).toEqual({ kind: "building", week: 6, of: 6 });
    expect(at(42).kind).toBe("trend");
  });

  it("stays level for steady training instead of climbing from zero", () => {
    const trend = fitnessTrend(daily(42), addDays(FIRST, 41));
    expect(trend).toMatchObject({ kind: "trend", early: true, value: 40 });
    expect(trend).not.toHaveProperty("change");
  });

  it("settles after twelve weeks and compares with four weeks ago", () => {
    expect(fitnessTrend(daily(84), addDays(FIRST, 83))).toMatchObject({
      early: false,
      value: 40,
      change: 0,
    });
    const harder = [...daily(56), ...daily(84, 80).slice(56)];
    const trend = fitnessTrend(harder, addDays(FIRST, 83));
    // 40 + 40 × (1 - (41/42)^28) = 59.6
    expect(trend).toMatchObject({ value: 60, change: 20 });
  });

  it("does not take a day without a run yet for a rest day", () => {
    const runs = daily(60);
    expect(fitnessTrend(runs, addDays(FIRST, 60))).toEqual(fitnessTrend(runs, addDays(FIRST, 59)));
  });

  it("shows no line when more than a fifth of the recent runs have no load", () => {
    const withGaps = (missing: number) =>
      daily(50).map((r, i) => {
        const { load: _load, ...rest } = r;
        return i < missing ? rest : r;
      });
    expect(fitnessTrend(withGaps(10), addDays(FIRST, 49)).kind).toBe("trend");
    expect(fitnessTrend(withGaps(11), addDays(FIRST, 49))).toEqual({
      kind: "gaps",
      missing: 11,
      runs: 50,
    });
  });
});
