import { describe, expect, it } from "vitest";
import { encodeFit, MANUFACTURER, SPORT } from "../testing/fit-fixture";
import { garminRun } from "../testing/fit-fixture";
import { parseFitDetail } from "./fit";
import { activityStreams, type FitRecord, STREAM_POINTS } from "./streams";

const TRACK = { lat: 40.4153, lon: -3.6845, altitude_m: 650 };
const LAPS = [
  { distance_m: 1000, duration_s: 330, hr_avg: 140 },
  { distance_m: 1000, duration_s: 230, hr_avg: 170 },
  { distance_m: 1000, duration_s: 340, hr_avg: 150 },
];
const withRecords = () =>
  encodeFit({
    manufacturer: MANUFACTURER.garmin,
    sport: SPORT.running,
    startUtc: new Date("2026-12-15T06:30:00Z"),
    laps: LAPS,
    records: TRACK,
  });

describe("parseFitDetail", () => {
  it("reads the summary and the streams from one file", async () => {
    const { activity, streams } = await parseFitDetail(withRecords());
    expect(activity.distance_m).toBe(3000);
    expect(streams?.points.length).toBeGreaterThan(100);
    expect(streams?.points.length).toBeLessThanOrEqual(STREAM_POINTS + 1);
  });

  it("has no streams for a file with laps only", async () => {
    const detail = await parseFitDetail(garminRun());
    expect(detail.streams).toBeUndefined();
  });
});

describe("activityStreams", () => {
  it("follows the pace of each lap", async () => {
    const { streams } = await parseFitDetail(withRecords());
    const at = (m: number) => streams?.points.find((p) => p.distance_m >= m);
    expect(at(500)?.pace_s_per_km).toBeCloseTo(330, 0);
    expect(at(1500)?.pace_s_per_km).toBeCloseTo(230, 0);
    expect(at(2500)?.pace_s_per_km).toBeCloseTo(340, 0);
  });

  it("counts every second of heart rate once", async () => {
    const { streams } = await parseFitDetail(withRecords());
    const total = [...(streams?.hrSeconds.values() ?? [])].reduce((a, b) => a + b, 0);
    // The first record starts the clock, so one second fewer than the run.
    expect(total).toBe(330 + 230 + 340 - 1);
  });

  it("keeps the route as a shape in metres, never as coordinates", async () => {
    const { streams } = await parseFitDetail(withRecords());
    const route = streams?.route ?? [];
    expect(route.length).toBeGreaterThan(100);
    const radius = 3000 / (2 * Math.PI) + 1;
    for (const p of route) {
      expect(Math.abs(p.east_m)).toBeLessThanOrEqual(radius);
      expect(Math.abs(p.north_m)).toBeLessThanOrEqual(radius);
    }
    expect(JSON.stringify(route)).not.toContain("40.41");
  });

  it("leaves a pause out of the pace", () => {
    const start = Date.parse("2026-12-15T06:30:00Z");
    const records: FitRecord[] = [];
    for (let s = 0; s <= 600; s++) {
      // Two minutes stopped at 1 km, then on at the same speed.
      const clock = s <= 300 ? s : s + 120;
      records.push({ timestamp: new Date(start + clock * 1000), distance: (s * 1000) / 300 });
    }
    const streams = activityStreams(records);
    const paces = streams?.points.map((p) => p.pace_s_per_km ?? 0) ?? [];
    expect(Math.max(...paces)).toBeCloseTo(300, 0);
  });

  it("needs records with a distance", () => {
    expect(activityStreams([])).toBeUndefined();
    expect(activityStreams([{ timestamp: new Date(), heart_rate: 140 }])).toBeUndefined();
  });
});
