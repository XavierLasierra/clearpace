import { describe, expect, it } from "vitest";
import { racePrediction } from "./prediction";

describe("racePrediction", () => {
  it("predicts a race from the one in the profile", () => {
    const from = { distance: "5k", time_s: 1146, date: "2026-12-08" } as const;
    const half = racePrediction(from, "half");
    expect(half).toMatchObject({ from, optimistic: false });
    expect(half?.time_s).toBeCloseTo(5258, -1);
    expect(racePrediction(from, "5k")?.time_s).toBeCloseTo(1146, 0);
  });

  it("warns for a marathon, unless it comes from one", () => {
    expect(racePrediction({ distance: "10k", time_s: 2400 }, "marathon")?.optimistic).toBe(true);
    expect(racePrediction({ distance: "marathon", time_s: 12000 }, "marathon")?.optimistic).toBe(
      false
    );
  });

  it("gives nothing without a race, or for a time that is no running pace", () => {
    expect(racePrediction(undefined, "half")).toBeUndefined();
    expect(racePrediction({ distance: "5k", time_s: 90_000 }, "half")).toBeUndefined();
  });
});
