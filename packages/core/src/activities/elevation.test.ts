import { describe, expect, it } from "vitest";
import { climbOf, matchRepeatedSpots, MIN_CLIMB_M, smoothGpsAltitude } from "./elevation";

const STEP_M = 20;
const distances = Array.from({ length: 500 }, (_, i) => i * STEP_M);
/** Drift of ±8 m that turns every 100 m or so, as GPS altitude does. */
const noise = (i: number) => 8 * Math.sin(i * 1.3) * Math.cos(i * 0.37);

const gpsClimb = (altitudes: ReadonlyArray<number | undefined>) =>
  climbOf(smoothGpsAltitude(distances, altitudes), MIN_CLIMB_M.gps);

describe("smoothGpsAltitude", () => {
  it("finds no climb in noise on flat ground", () => {
    expect(gpsClimb(distances.map((_, i) => 20 + noise(i)))).toBe(0);
  });

  it("keeps a long hill under the noise", () => {
    const hill = distances.map((d, i) => 60 * Math.sin((Math.PI * d) / 10_000) + noise(i));
    expect(Math.abs(gpsClimb(hill) - 60)).toBeLessThanOrEqual(6);
  });

  it("counts gentle rises of a few metres", () => {
    // Two rises of 6 m each.
    const rolling = distances.map((d) => 10 + 3 * Math.cos((2 * Math.PI * d) / 5000));
    const climb = gpsClimb(rolling);
    expect(climb).toBeGreaterThanOrEqual(10);
    expect(climb).toBeLessThanOrEqual(12);
  });

  it("leaves gaps where the file has no altitude", () => {
    const smoothed = smoothGpsAltitude([0, 10, 20], [5, undefined, 7]);
    expect(smoothed[1]).toBeUndefined();
    expect(smoothed[0]).toBeCloseTo(6);
  });
});

describe("matchRepeatedSpots", () => {
  const TURN_M = 5000;
  const outAndBack = distances.map((d) => ({
    distance_m: d,
    east_m: d <= TURN_M ? d : 2 * TURN_M - d,
    north_m: 0,
  }));

  it("drops a start that reads too low when the way back passes the same road", () => {
    const flatButLowAtFirst = distances.map((d) => 12 - 35 * Math.max(0, 1 - d / 1200));
    expect(gpsClimb(flatButLowAtFirst)).toBeGreaterThan(20);
    expect(gpsClimb(matchRepeatedSpots(distances, flatButLowAtFirst, outAndBack))).toBe(0);
  });

  it("mirrors the way out and the way back", () => {
    const drifting = distances.map((d, i) => d / 500 + noise(i));
    const matched = matchRepeatedSpots(distances, drifting, outAndBack);
    const indexAt = (d: number) => distances.indexOf(d);
    expect(matched[indexAt(3000)]).toBeCloseTo(matched[indexAt(7000)] ?? 0);
  });

  it("keeps a real hill on the way out and back", () => {
    const hill = outAndBack.map((p) => (40 * p.east_m) / TURN_M);
    const climb = gpsClimb(matchRepeatedSpots(distances, hill, outAndBack));
    expect(Math.abs(climb - 40)).toBeLessThanOrEqual(4);
  });

  it("changes nothing on a route that never repeats", () => {
    const oneWay = distances.map((d) => ({ distance_m: d, east_m: d * 2, north_m: 0 }));
    const altitudes = distances.map((_, i) => noise(i));
    matchRepeatedSpots(distances, altitudes, oneWay).forEach((matched, i) => {
      expect(matched).toBeCloseTo(altitudes[i] ?? NaN);
    });
  });
});

describe("climbOf", () => {
  it("adds up separate climbs and skips the small ones", () => {
    expect(climbOf([0, 12, 0, 1, 0, 20], 2)).toBe(32);
  });

  it("is zero without altitude", () => {
    expect(climbOf([undefined, undefined], 2)).toBe(0);
  });
});
