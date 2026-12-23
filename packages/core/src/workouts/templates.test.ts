import { describe, expect, it } from "vitest";
import type { PaceRange } from "../units/pace-range";
import { SESSION_TYPES } from "../vault/schema";
import { MAX_WORK_MIN, stepsFor } from "./templates";
import { expandSteps, isRepeat, stepsSchema } from "./workout";

const EASY: PaceRange = [330, 360];
const PACE: PaceRange = [250, 256];
const RUN_TYPES = SESSION_TYPES.filter((t) => t !== "strength");

describe("stepsFor", () => {
  it("has no steps for strength", () => {
    expect(stepsFor("strength", 0, undefined, EASY)).toBeUndefined();
  });

  it("adds up to the session distance and validates, for every run type and distance", () => {
    for (const type of RUN_TYPES) {
      for (let distance = 100; distance <= 42_200; distance += 100) {
        const steps = stepsFor(type, distance, PACE, EASY);
        const total = expandSteps(steps ?? []).reduce((sum, s) => sum + (s.distance_m ?? 0), 0);
        expect({ type, distance, total }).toEqual({ type, distance, total: distance });
        expect(stepsSchema.safeParse(steps).success).toBe(true);
      }
    }
  });

  it("runs easy, long and race sessions as one step at their pace", () => {
    expect(stepsFor("long", 18_000, EASY, EASY)).toEqual([
      { kind: "run", distance_m: 18_000, pace_min_s_per_km: 330, pace_max_s_per_km: 360 },
    ]);
  });

  it("builds intervals as a warm-up, 1 km repeats with 400 m jogs, and the rest split around them", () => {
    const steps = stepsFor("intervals", 10_000, PACE, EASY) ?? [];
    expect(steps.map((s) => (isRepeat(s) ? `${s.repeat}x` : s.kind))).toEqual([
      "warmup",
      "4x",
      "cooldown",
    ]);
    expect(steps[0]).toMatchObject({ distance_m: 2400, pace_min_s_per_km: 330 });
    expect(steps[1]).toMatchObject({
      steps: [
        { kind: "run", distance_m: 1000, pace_min_s_per_km: 250 },
        { kind: "recover", distance_m: 400 },
      ],
    }); // 10 km - 2 km warm-up - 1.5 km cool-down leaves 6.5 km: four sets of 1.4 km, 900 m over.
    expect(steps[2]).toMatchObject({ kind: "cooldown", distance_m: 2000 });
  });

  it("keeps fast running within its time limit, however long the session", () => {
    for (const type of ["tempo", "threshold", "intervals", "repetition"] as const) {
      for (const pace of [PACE, [360, 366] as const]) {
        const steps = expandSteps(stepsFor(type, 30_000, pace, EASY) ?? []);
        const fast_m = steps
          .filter((s) => s.kind === "run")
          .reduce((sum, s) => sum + (s.distance_m ?? 0), 0);
        const minutes = ((fast_m / 1000) * (pace[0] + pace[1])) / 2 / 60;
        expect(minutes).toBeLessThanOrEqual(MAX_WORK_MIN[type] ?? 0);
        expect(minutes).toBeGreaterThan((MAX_WORK_MIN[type] ?? 0) * 0.8);
      }
    }
  });

  it("shortens intervals for slower runners, so none lasts over 5 minutes", () => {
    const [, repeat] = stepsFor("intervals", 10_000, [357, 363], EASY) ?? [];
    expect(repeat).toMatchObject({ steps: [{ distance_m: 800 }, { distance_m: 400 }] });
  });

  it("runs a short quality session as one block when two sets do not fit", () => {
    const steps = stepsFor("intervals", 3000, PACE, EASY) ?? [];
    expect(steps.some(isRepeat)).toBe(false);
    expect(steps[1]).toMatchObject({ kind: "run", pace_min_s_per_km: 250 });
  });
});
