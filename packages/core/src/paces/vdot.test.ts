import { describe, expect, it } from "vitest";
import { en } from "../i18n/en";
import { createTranslator } from "../i18n/translator";
import { FITNESS_SCORES, PACE_SHARES, TEST_DISTANCES_M } from "../testing/vdot-fixtures";
import {
  predictRaceTime,
  riegelTime,
  speedForVo2,
  sustainableFraction,
  trainingPaces,
  vdotFromRace,
  vo2Cost,
  type Explained,
} from "./vdot";

const ROUND_TRIP_TOLERANCE = 0.01;
const MARATHON_KM = 42.195;

// Independent plain implementation of the Daniels and Gilbert (1979) equations.
function independentOxCost(speed_m_per_min: number): number {
  return -4.6 + 0.182258 * speed_m_per_min + 0.000104 * speed_m_per_min * speed_m_per_min;
}

function independentFraction(minutes: number): number {
  return (
    0.8 + 0.1894393 * Math.exp(-0.012778 * minutes) + 0.2989558 * Math.exp(-0.1932605 * minutes)
  );
}

function independentScore(distance_m: number, time_s: number): number {
  const minutes = time_s / 60;
  return independentOxCost(distance_m / minutes) / independentFraction(minutes);
}

function independentRaceTime(score: number, distance_m: number): number {
  let lo = 60;
  let hi = 43_200;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (independentScore(distance_m, mid) > score) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

describe("Daniels and Gilbert equations", () => {
  it("inverts vo2Cost with speedForVo2", () => {
    for (const vo2 of [30, 45, 60, 75]) {
      expect(vo2Cost(speedForVo2(vo2))).toBeCloseTo(vo2, 8);
    }
    expect(sustainableFraction(10)).toBeGreaterThan(sustainableFraction(60));
  });
});

describe("vdotFromRace and predictRaceTime", () => {
  const grid = FITNESS_SCORES.flatMap((score) =>
    TEST_DISTANCES_M.map((distance_m) => ({ score, distance_m }))
  );

  it.each(grid)(
    "round-trips fitness score $score at $distance_m m within 0.01",
    ({ score, distance_m }) => {
      const time_s = predictRaceTime(score, distance_m).value;
      const recovered = vdotFromRace(distance_m, time_s).value;
      expect(Math.abs(recovered - score)).toBeLessThan(ROUND_TRIP_TOLERANCE);
    }
  );

  it("gives higher scores for faster times and longer times for longer distances", () => {
    for (const distance_m of TEST_DISTANCES_M) {
      const baseTime = predictRaceTime(50, distance_m).value;
      expect(vdotFromRace(distance_m, baseTime - 60).value).toBeGreaterThan(
        vdotFromRace(distance_m, baseTime).value
      );
    }
    for (const score of FITNESS_SCORES) {
      const times = TEST_DISTANCES_M.map((d) => predictRaceTime(score, d).value);
      for (let i = 1; i < times.length; i++) {
        expect(times[i]!).toBeGreaterThan(times[i - 1]!);
      }
    }
  });

  it.each([
    { score: 35, distance_m: 5000, time_s: 1620 },
    { score: 50, distance_m: 10_000, time_s: 2480 },
    { score: 55, distance_m: 21_097.5, time_s: 5060 },
    { score: 65, distance_m: 42_195, time_s: 9150 },
  ])(
    "matches an independent bisection solver at $distance_m m ($time_s s / score $score)",
    ({ score, distance_m, time_s }) => {
      expect(vdotFromRace(distance_m, time_s).value).toBeCloseTo(
        independentScore(distance_m, time_s),
        6
      );
      expect(predictRaceTime(score, distance_m).value).toBeCloseTo(
        independentRaceTime(score, distance_m),
        1
      );
    }
  );
});

describe("trainingPaces", () => {
  it.each([35, 50, 65])(
    "places every pace at its documented share of fitness score %s",
    (score) => {
      const paces = trainingPaces(score).value;
      const shareForPace = (s_per_km: number) => independentOxCost((1000 * 60) / s_per_km) / score;

      expect(paces.easy_s_per_km[0]).toBeGreaterThan(paces.easy_s_per_km[1]);
      expect(shareForPace(paces.easy_s_per_km[0])).toBeCloseTo(PACE_SHARES.easySlow, 4);
      expect(shareForPace(paces.easy_s_per_km[1])).toBeCloseTo(PACE_SHARES.easyFast, 4);
      expect(shareForPace(paces.threshold_s_per_km)).toBeCloseTo(PACE_SHARES.threshold, 4);
      expect(shareForPace(paces.interval_s_per_km)).toBeCloseTo(PACE_SHARES.interval, 4);
      expect(shareForPace(paces.repetition_s_per_km)).toBeCloseTo(PACE_SHARES.repetition, 4);
      expect(paces.marathon_s_per_km).toBeCloseTo(
        predictRaceTime(score, 42_195).value / MARATHON_KM,
        6
      );
    }
  );

  it("gives faster paces (fewer s/km) for higher fitness scores", () => {
    const p40 = trainingPaces(40).value;
    const p50 = trainingPaces(50).value;
    const p60 = trainingPaces(60).value;

    expect(p60.easy_s_per_km[0]).toBeLessThan(p50.easy_s_per_km[0]);
    expect(p50.easy_s_per_km[0]).toBeLessThan(p40.easy_s_per_km[0]);
    expect(p60.easy_s_per_km[1]).toBeLessThan(p50.easy_s_per_km[1]);
    expect(p50.easy_s_per_km[1]).toBeLessThan(p40.easy_s_per_km[1]);

    for (const key of [
      "marathon_s_per_km",
      "threshold_s_per_km",
      "interval_s_per_km",
      "repetition_s_per_km",
    ] as const) {
      expect(p60[key]).toBeLessThan(p50[key]);
      expect(p50[key]).toBeLessThan(p40[key]);
    }
  });
});

describe("riegelTime", () => {
  it("scales 20:00 5K to 10K at about 2501.8 s", () => {
    const result = riegelTime(1200, 5000, 10_000);
    expect(result.value).toBeCloseTo(2501.9, 0);
  });
});

describe("input validation", () => {
  it.each([0, -10, Number.NaN, Number.POSITIVE_INFINITY])(
    "throws RangeError on invalid input %s",
    (bad) => {
      expect(() => vo2Cost(bad)).toThrow(RangeError);
      expect(() => sustainableFraction(bad)).toThrow(RangeError);
      expect(() => speedForVo2(bad)).toThrow(RangeError);
      expect(() => vdotFromRace(bad, 1200)).toThrow(RangeError);
      expect(() => vdotFromRace(5000, bad)).toThrow(RangeError);
      expect(() => predictRaceTime(bad, 5000)).toThrow(RangeError);
      expect(() => predictRaceTime(50, bad)).toThrow(RangeError);
      expect(() => riegelTime(bad, 5000, 10_000)).toThrow(RangeError);
      expect(() => riegelTime(1200, bad, 10_000)).toThrow(RangeError);
      expect(() => riegelTime(1200, 5000, bad)).toThrow(RangeError);
      expect(() => trainingPaces(bad)).toThrow(RangeError);
    }
  );
});

describe("explanations", () => {
  it("uses valid en keys and fills every placeholder", () => {
    const t = createTranslator();
    const results: Explained<unknown>[] = [
      vdotFromRace(5000, 1197),
      predictRaceTime(50, 21_097.5),
      riegelTime(1200, 5000, 10_000),
      trainingPaces(50),
    ];

    for (const { explain } of results) {
      expect(explain.key in en).toBe(true);
      const rendered = t(explain.key, explain.vars);
      expect(rendered).not.toContain("{");
      expect(rendered).not.toContain("}");
    }
  });

  it("refuses paces that are not running and scores with no race time", () => {
    expect(() => vdotFromRace(100, 1_000_000)).toThrow(RangeError);
    expect(() => predictRaceTime(1e300, 5000)).toThrow(RangeError);
  });

  it("predicts short and ultra distances that round-trip", () => {
    for (const distance of [400, 100_000]) {
      const time = predictRaceTime(50, distance).value;
      expect(vdotFromRace(distance, time).value).toBeCloseTo(50, 2);
    }
  });
});
