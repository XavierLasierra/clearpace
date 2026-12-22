import { describe, expect, it } from "vitest";
import type { ActivityNote } from "../vault/schema";
import { estimateProfile } from "./estimate-profile";

const TODAY = "2026-12-22";
const run = (
  date: string,
  distance_m: number,
  pace_s_per_km: number,
  hr_avg_bpm: number,
  hr_max_bpm: number
): ActivityNote => ({
  clearpace: 1,
  kind: "activity",
  date,
  distance_m,
  duration_s: (distance_m / 1000) * pace_s_per_km,
  pace_s_per_km,
  hr_avg_bpm,
  hr_max_bpm,
  origin: "fit",
  source_id: `fit-${date}`,
});
const EASY = [
  run("2026-12-01", 8000, 345, 142, 158),
  run("2026-12-03", 6000, 350, 140, 155),
  run("2026-12-05", 14_000, 340, 146, 165),
  run("2026-12-10", 5000, 345, 141, 152),
];
const RACE = run("2026-12-08", 5015, 229, 170, 182);

describe("estimateProfile", () => {
  it("reads the race, maximum and threshold from a hard 5K", () => {
    expect(estimateProfile([...EASY, RACE], TODAY)).toEqual({
      hr_max_bpm: 182,
      hr_threshold_bpm: 164,
      race: { distance: "5k", time_s: 1145, date: "2026-12-08" },
    });
  });

  it("guesses no race or threshold from easy runs", () => {
    const easy = [...EASY, run("2026-12-12", 5000, 338, 150, 160)];
    expect(estimateProfile(easy, TODAY)).toEqual({ hr_max_bpm: 165 });
  });

  it("works from the maximum the runner gave", () => {
    expect(estimateProfile(EASY, TODAY, 190)).toEqual({ hr_max_bpm: 190, hr_threshold_bpm: 171 });
  });

  it("keeps the race, and threshold no higher than its average, under a high given maximum", () => {
    expect(estimateProfile([...EASY, RACE], TODAY, 195)).toEqual({
      hr_max_bpm: 195,
      hr_threshold_bpm: 170,
      race: { distance: "5k", time_s: 1145, date: "2026-12-08" },
    });
  });

  it("ignores old runs, strength and an empty vault", () => {
    const strength: ActivityNote = { ...RACE, sport: "strength" };
    const old = { ...RACE, date: "2026-06-01" };
    expect(estimateProfile([strength, old], TODAY)).toEqual({});
    expect(estimateProfile([], TODAY)).toEqual({});
  });
});
