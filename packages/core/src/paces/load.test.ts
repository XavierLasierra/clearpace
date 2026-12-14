import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { RACE_DISTANCES } from "../vault/schema";
import { RACE_DISTANCE_M, runnerProfile, activityLoad } from "./load";
import { trainingPaces } from "./vdot";

const HOUR = 3600;
const hrProfile = { hr_rest_bpm: 50, hr_threshold_bpm: 170 };

describe("activityLoad", () => {
  it("scores an hour at threshold heart rate as 100", () => {
    const load = activityLoad({ duration_s: HOUR, distance_m: 12000, hr_avg_bpm: 170 }, hrProfile);
    expect(load?.value).toBe(100);
  });

  it("squares the intensity: half the heart-rate reserve scores a quarter", () => {
    const load = activityLoad({ duration_s: HOUR, distance_m: 10000, hr_avg_bpm: 110 }, hrProfile);
    expect(load?.value).toBe(25);
  });

  it("scores an hour at threshold pace as about 100", () => {
    const threshold = trainingPaces(50).value.threshold_s_per_km;
    const distance_m = (HOUR / threshold) * 1000;
    const load = activityLoad({ duration_s: HOUR, distance_m }, { vdot: 50 });
    expect(load?.value).toBeCloseTo(100, 0);
    expect(load?.explain.key).toBe("load.explain.pace");
  });

  it("prefers heart rate to pace when both are possible", () => {
    const load = activityLoad(
      { duration_s: HOUR, distance_m: 12000, hr_avg_bpm: 170 },
      { ...hrProfile, vdot: 50 }
    );
    expect(load?.explain.key).toBe("load.explain.hr");
  });

  it("falls back to pace when the heart-rate profile is incomplete or inverted", () => {
    const run = { duration_s: HOUR, distance_m: 12000, hr_avg_bpm: 150 };
    expect(activityLoad(run, { hr_rest_bpm: 50, vdot: 50 })?.explain.key).toBe("load.explain.pace");
    expect(
      activityLoad(run, { hr_rest_bpm: 170, hr_threshold_bpm: 60, vdot: 50 })?.explain.key
    ).toBe("load.explain.pace");
  });

  it("has no load without a profile or without time", () => {
    expect(activityLoad({ duration_s: HOUR, distance_m: 12000, hr_avg_bpm: 150 }, {})).toBe(
      undefined
    );
    expect(activityLoad({ duration_s: 0, distance_m: 12000 }, { vdot: 50 })).toBeUndefined();
  });

  it("scores above 100 an hour harder than threshold", () => {
    const load = activityLoad({ duration_s: HOUR, distance_m: 15000, hr_avg_bpm: 182 }, hrProfile);
    expect(load?.value).toBeCloseTo(121, 0);
  });

  it("has no load for a duration or pace that is not finite", () => {
    const run = { duration_s: Number.POSITIVE_INFINITY, distance_m: 10000, hr_avg_bpm: 150 };
    expect(activityLoad(run, hrProfile)).toBeUndefined();
    expect(activityLoad({ ...run, hr_avg_bpm: undefined }, { vdot: 50 })).toBeUndefined();
  });

  it("never goes below zero", () => {
    const walk = activityLoad({ duration_s: HOUR, distance_m: 1000 }, { vdot: 50 });
    const resting = activityLoad({ duration_s: HOUR, distance_m: 0, hr_avg_bpm: 40 }, hrProfile);
    expect(walk?.value).toBe(0);
    expect(resting?.value).toBe(0);
  });

  it("explains itself with every placeholder filled", () => {
    const t = createTranslator();
    for (const load of [
      activityLoad({ duration_s: HOUR, distance_m: 12000, hr_avg_bpm: 150 }, hrProfile),
      activityLoad({ duration_s: HOUR, distance_m: 12000 }, { vdot: 50 }),
    ]) {
      expect(load && t(load.explain.key, load.explain.vars)).not.toContain("{");
    }
  });
});

describe("runnerProfile", () => {
  it("knows every race distance", () => {
    for (const distance of RACE_DISTANCES) expect(RACE_DISTANCE_M[distance]).toBeGreaterThan(0);
  });

  it("derives VDOT from the recent race and drops unset values", () => {
    const profile = runnerProfile({
      hr_rest_bpm: 0,
      race: { distance: "5k", time_s: 19 * 60 + 57 },
    });
    expect(profile.vdot).toBeCloseTo(50, 0);
    expect(profile).not.toHaveProperty("hr_rest_bpm");
  });

  it("leaves VDOT out for a race time that is not a run", () => {
    expect(runnerProfile({ race: { distance: "marathon", time_s: 1_000_000 } })).toEqual({});
  });
});
