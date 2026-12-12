import { describe, expect, it } from "vitest";
import { en } from "../i18n/en";
import { createTranslator } from "../i18n/translator";
import {
  PACE_TOLERANCE_S_PER_KM,
  PACES_VDOT_50,
  VDOT_POINTS,
  VDOT_TOLERANCE,
} from "../testing/vdot-fixtures";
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

const PREDICTION_TOLERANCE_SHARE = 0.005;
const ROUND_TRIP_VDOT_TOLERANCE = 0.01;

describe("Daniels and Gilbert equations", () => {
  it("inverts vo2Cost with speedForVo2", () => {
    for (const vo2 of [30, 45, 60, 75]) {
      expect(vo2Cost(speedForVo2(vo2))).toBeCloseTo(vo2, 8);
    }
    expect(sustainableFraction(10)).toBeGreaterThan(sustainableFraction(60));
  });
});

describe("vdotFromRace", () => {
  it.each(VDOT_POINTS)(
    "matches VDOT $vdot at $distance_m m in $time_s s within tolerance",
    ({ vdot, distance_m, time_s }) => {
      const result = vdotFromRace(distance_m, time_s);
      expect(Math.abs(result.value - vdot)).toBeLessThanOrEqual(VDOT_TOLERANCE);
    }
  );
});

describe("predictRaceTime", () => {
  it.each(VDOT_POINTS)(
    "predicts $distance_m m at VDOT $vdot within 0.5% of $time_s s",
    ({ vdot, distance_m, time_s }) => {
      const predicted = predictRaceTime(vdot, distance_m).value;
      expect(Math.abs(predicted - time_s) / time_s).toBeLessThanOrEqual(PREDICTION_TOLERANCE_SHARE);
    }
  );

  it.each(VDOT_POINTS)(
    "round-trips with vdotFromRace for VDOT $vdot at $distance_m m",
    ({ vdot, distance_m }) => {
      const time_s = predictRaceTime(vdot, distance_m).value;
      const recovered = vdotFromRace(distance_m, time_s).value;
      expect(Math.abs(recovered - vdot)).toBeLessThan(ROUND_TRIP_VDOT_TOLERANCE);
    }
  );
});

describe("trainingPaces", () => {
  it("matches PACES_VDOT_50 within PACE_TOLERANCE_S_PER_KM", () => {
    const paces = trainingPaces(PACES_VDOT_50.vdot).value;
    // PACES_VDOT_50 stores easy as [fast, slow]; TrainingPaces stores [slow, fast].
    expect(paces.easy_s_per_km[0]).toBeGreaterThan(paces.easy_s_per_km[1]);
    expect(Math.abs(paces.easy_s_per_km[0] - PACES_VDOT_50.easy_s_per_km[0])).toBeLessThanOrEqual(
      PACE_TOLERANCE_S_PER_KM
    );
    expect(Math.abs(paces.easy_s_per_km[1] - PACES_VDOT_50.easy_s_per_km[1])).toBeLessThanOrEqual(
      PACE_TOLERANCE_S_PER_KM
    );
    expect(Math.abs(paces.marathon_s_per_km - PACES_VDOT_50.marathon_s_per_km)).toBeLessThanOrEqual(
      PACE_TOLERANCE_S_PER_KM
    );
    expect(
      Math.abs(paces.threshold_s_per_km - PACES_VDOT_50.threshold_s_per_km)
    ).toBeLessThanOrEqual(PACE_TOLERANCE_S_PER_KM);
    expect(Math.abs(paces.interval_s_per_km - PACES_VDOT_50.interval_s_per_km)).toBeLessThanOrEqual(
      PACE_TOLERANCE_S_PER_KM
    );
    expect(
      Math.abs(paces.repetition_s_per_km - PACES_VDOT_50.repetition_s_per_km)
    ).toBeLessThanOrEqual(PACE_TOLERANCE_S_PER_KM);
  });

  it("gives faster paces (fewer s/km) for higher VDOT", () => {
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

  it("refuses paces that are not running and VDOTs with no race time", () => {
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
