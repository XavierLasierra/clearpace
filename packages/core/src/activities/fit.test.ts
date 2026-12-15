import { describe, expect, it } from "vitest";
import { encodeFit, garminRun, garminStrength, MANUFACTURER, SPORT } from "../testing/fit-fixture";
import { parseFitActivity } from "./fit";

describe("parseFitActivity", () => {
  it("reads a Garmin run with local time, laps and heart rate", async () => {
    const run = await parseFitActivity(garminRun());
    expect(run).toMatchObject({
      type: "run",
      sport: "running",
      start: "2026-12-15T07:30:00+01:00",
      date: "2026-12-15",
      distance_m: 3000,
      duration_s: 900,
      hr_avg_bpm: 153,
      hr_max_bpm: 181,
      origin: "fit",
      sourceId: "fit-3456789012-1797316200",
    });
    expect(run.laps).toEqual([
      { distance_m: 1000, duration_s: 330, hr_avg_bpm: 140 },
      { distance_m: 1000, duration_s: 230, hr_avg_bpm: 170 },
      { distance_m: 1000, duration_s: 340, hr_avg_bpm: 150 },
    ]);
  });

  it("reads another brand's file without heart rate or serial", async () => {
    const bytes = encodeFit({
      manufacturer: MANUFACTURER.coros,
      sport: SPORT.running,
      startUtc: new Date("2026-12-16T18:00:00Z"),
      offsetMinutes: -300,
      laps: [{ distance_m: 5000, duration_s: 1500 }],
    });
    const run = await parseFitActivity(bytes);
    expect(run).toMatchObject({
      start: "2026-12-16T13:00:00-05:00",
      distance_m: 5000,
      duration_s: 1500,
    });
    expect(run.hr_avg_bpm).toBeUndefined();
    expect(run.laps[0]).not.toHaveProperty("hr_avg_bpm");
    expect(run.sourceId).toMatch(/^fit-[0-9a-z]+$/);
    expect(await parseFitActivity(bytes)).toHaveProperty("sourceId", run.sourceId);
  });

  it("marks non-running sports", async () => {
    const ride = await parseFitActivity(
      encodeFit({
        manufacturer: MANUFACTURER.garmin,
        serial: 1,
        sport: SPORT.cycling,
        startUtc: new Date("2026-12-17T10:00:00Z"),
        laps: [{ distance_m: 20000, duration_s: 2400 }],
      })
    );
    expect(ride).toMatchObject({ type: undefined, sport: "cycling" });
  });

  it("rejects bytes that are not a FIT activity", async () => {
    await expect(parseFitActivity(new Uint8Array([1, 2, 3]))).rejects.toBeDefined();
  });

  it("reads a strength workout as strength, with time and heart rate but no distance or laps", async () => {
    const lift = await parseFitActivity(garminStrength());
    expect(lift).toMatchObject({
      type: "strength",
      sport: "training",
      start: "2026-12-15T18:00:00+01:00",
      distance_m: 0,
      duration_s: 2400,
      laps: [],
    });
  });
});
