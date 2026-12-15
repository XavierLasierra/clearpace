import { describe, expect, it } from "vitest";
import type { PaceRange } from "../units/pace-range";
import { expandSteps, stepsSchema, type WorkoutItem, workoutBars, workoutTotals } from "./workout";

const EASY: PaceRange = [330, 360];
const INTERVALS: WorkoutItem[] = [
  { kind: "warmup", distance_m: 2000 },
  {
    repeat: 6,
    steps: [
      { kind: "run", distance_m: 800, pace_min_s_per_km: 250, pace_max_s_per_km: 260 },
      { kind: "recover", distance_m: 400 },
    ],
  },
  { kind: "cooldown", duration_s: 600 },
];

describe("stepsSchema", () => {
  it("accepts steps and one level of repeats", () => {
    expect(stepsSchema.safeParse(INTERVALS).success).toBe(true);
  });

  it.each([
    ["an empty workout", []],
    ["a distance and a time", [{ kind: "run", distance_m: 1000, duration_s: 300 }]],
    ["half a pace target", [{ kind: "run", pace_min_s_per_km: 250 }]],
    [
      "a pace min slower than max",
      [{ kind: "run", pace_min_s_per_km: 300, pace_max_s_per_km: 250 }],
    ],
    [
      "pace and heart rate at once",
      [
        {
          kind: "run",
          pace_min_s_per_km: 250,
          pace_max_s_per_km: 260,
          hr_min_bpm: 150,
          hr_max_bpm: 160,
        },
      ],
    ],
    ["a heart rate min above max", [{ kind: "run", hr_min_bpm: 170, hr_max_bpm: 150 }]],
    ["a repeat once", [{ repeat: 1, steps: [{ kind: "run" }] }]],
    ["a repeat without steps", [{ repeat: 3, steps: [] }]],
    ["a repeat inside a repeat", [{ repeat: 2, steps: [{ repeat: 2, steps: [{ kind: "run" }] }] }]],
    ["an unknown kind", [{ kind: "swim" }]],
  ])("rejects %s", (_, steps) => {
    expect(stepsSchema.safeParse(steps).success).toBe(false);
  });
});

describe("expandSteps", () => {
  it("writes repeats out in order", () => {
    const kinds = expandSteps(INTERVALS).map((s) => s.kind);
    expect(kinds).toHaveLength(14);
    expect(kinds.slice(0, 4)).toEqual(["warmup", "run", "recover", "run"]);
    expect(kinds.at(-1)).toBe("cooldown");
  });
});

describe("workoutTotals", () => {
  it("adds distances, and estimates the time of distance steps from their pace", () => {
    const totals = workoutTotals(
      [{ kind: "run", distance_m: 1000, pace_min_s_per_km: 240, pace_max_s_per_km: 260 }],
      EASY
    );
    expect(totals).toEqual({ distance_m: 1000, duration_s: 250, open: false });
  });

  it("estimates the distance of timed steps at easy pace, except rest", () => {
    const totals = workoutTotals(
      [
        { kind: "cooldown", duration_s: 345 },
        { kind: "rest", duration_s: 60 },
      ],
      EASY
    );
    expect(totals.distance_m).toBeCloseTo(1000);
    expect(totals.duration_s).toBe(405);
  });

  it("flags a lap-button step as open", () => {
    expect(workoutTotals([{ kind: "warmup" }], EASY).open).toBe(true);
  });

  it("sums a whole interval session", () => {
    expect(workoutTotals(INTERVALS, EASY).distance_m).toBeCloseTo(
      2000 + 6 * 1200 + (600 / 345) * 1000
    );
  });
});

describe("workoutBars", () => {
  it("draws one bar per step, widths summing to one and the fastest step full height", () => {
    const bars = workoutBars(INTERVALS, EASY);
    expect(bars).toHaveLength(14);
    expect(bars.reduce((sum, b) => sum + b.share, 0)).toBeCloseTo(1);
    expect(Math.max(...bars.map((b) => b.height))).toBe(1);
    const [warmup, work, recover] = bars;
    expect(work?.height).toBe(1);
    expect(recover?.height).toBeLessThan(warmup?.height ?? 0);
  });
});
