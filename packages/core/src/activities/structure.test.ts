import { describe, expect, it } from "vitest";
import type { LapSummary } from "./activity";
import { lapStructure, workLaps } from "./structure";

/** A lap of `distance_m` at `pace` seconds per km. */
const lap = (distance_m: number, pace: number): LapSummary => ({
  distance_m,
  duration_s: (distance_m / 1000) * pace,
});

describe("lapStructure", () => {
  it("finds intervals in repeated fast laps with jogs between", () => {
    const reps = Array.from({ length: 6 }, () => [lap(800, 230), lap(400, 380)]).flat();
    expect(lapStructure([lap(2000, 330), ...reps, lap(2000, 330)])).toBe("intervals");
  });

  it("counts standing rests as recoveries", () => {
    const rest: LapSummary = { distance_m: 0, duration_s: 90 };
    expect(lapStructure([lap(1000, 240), rest, lap(1000, 240), rest, lap(1000, 240)])).toBe(
      "intervals"
    );
  });

  it("calls auto-laps of a steady run steady", () => {
    const paces = [330, 325, 335, 328, 322, 331, 327, 319, 333, 326];
    expect(lapStructure(paces.map((p) => lap(1000, p)))).toBeUndefined();
  });

  it("calls one tempo block between warm-up and cool-down steady", () => {
    const laps = [330, 325, 265, 262, 260, 263, 261, 328, 332].map((p) => lap(1000, p));
    expect(lapStructure(laps)).toBeUndefined();
  });

  it("calls a steady run with two stops steady", () => {
    const stop: LapSummary = { distance_m: 50, duration_s: 60 };
    const laps = [lap(1000, 330), lap(1000, 328), stop, lap(1000, 331), stop, lap(1000, 329)];
    expect(lapStructure([...laps, lap(1000, 327), lap(1000, 326)])).toBeUndefined();
  });

  it("needs enough laps to judge", () => {
    expect(lapStructure([])).toBeUndefined();
    expect(lapStructure([lap(400, 220), lap(400, 400), lap(400, 220)])).toBeUndefined();
  });
});

describe("workLaps", () => {
  it("marks the laps above the largest speed gap", () => {
    const laps: LapSummary[] = [
      { distance_m: 2000, duration_s: 685 },
      { distance_m: 5000, duration_s: 1405 },
      { distance_m: 2000, duration_s: 700 },
    ];
    expect(workLaps(laps)).toEqual([false, true, false]);
  });

  it("finds none in a run at one pace", () => {
    const laps: LapSummary[] = [
      { distance_m: 1000, duration_s: 300 },
      { distance_m: 1000, duration_s: 305 },
    ];
    expect(workLaps(laps)).toBeUndefined();
  });
});
