import { describe, expect, it } from "vitest";
import { encodeFit, MANUFACTURER, SPORT } from "../testing/fit-fixture";
import { activityProfile, profileReadout, ROUTE_TRIM_M } from "./activity-profile";
import { parseFitDetail } from "./fit";
import type { ActivityStreams } from "./streams";

async function streamsOf(altitude_m = 650, barometerAscent_m?: number): Promise<ActivityStreams> {
  const { streams } = await parseFitDetail(
    encodeFit({
      manufacturer: MANUFACTURER.garmin,
      sport: SPORT.running,
      startUtc: new Date("2026-12-15T06:30:00Z"),
      laps: [
        { distance_m: 2000, duration_s: 660, hr_avg: 140 },
        { distance_m: 2000, duration_s: 480, hr_avg: 172 },
      ],
      records: { lat: 40.4153, lon: -3.6845, altitude_m },
      ...(barometerAscent_m === undefined ? {} : { barometerAscent_m }),
    })
  );
  if (!streams) throw new Error("fixture has no streams");
  return streams;
}

describe("activityProfile", () => {
  it("charts speed, heart rate and elevation along the run", async () => {
    const profile = activityProfile(await streamsOf(), { route: "on" });
    expect(profile?.at.at(-1)).toBeCloseTo(1);
    const fastest = 2000 / 480;
    expect(profile?.speed.max).toBeGreaterThan(fastest);
    expect(profile?.speed.min).toBeLessThan(2000 / 660);
    expect(profile?.hr?.zones).toBeUndefined();
    // The fixture climbs 15 m, drops 30 m and climbs back 15 m; smoothing trims each climb.
    expect(profile?.altitude?.estimated).toBe(true);
    expect(profile?.altitude?.gain_m).toBeGreaterThanOrEqual(15);
    expect(profile?.altitude?.gain_m).toBeLessThanOrEqual(30);
  });

  it("trusts the climb of a watch with a barometer", async () => {
    const streams = await streamsOf(650, 34);
    expect(activityProfile(streams, { route: "off" })?.altitude).toMatchObject({
      gain_m: 34,
      estimated: false,
    });
    const unmeasured = activityProfile({ ...streams, barometer: {} }, { route: "off" });
    expect(unmeasured?.altitude?.gain_m).toBeGreaterThanOrEqual(28);
  });

  it("splits time into zones when threshold heart rate is set", async () => {
    const profile = activityProfile(await streamsOf(), { route: "off", thresholdHr: 175 });
    const zones = profile?.zones ?? [];
    expect(zones).toHaveLength(5);
    expect(zones.reduce((sum, z) => sum + z.share, 0)).toBeCloseTo(1);
    // At a 175 threshold the easy half (140 ± 3 bpm) is zone 1, the fast half (172 ± 3) zones 4–5.
    expect(zones[0]?.seconds).toBeGreaterThan(650);
    expect((zones[3]?.seconds ?? 0) + (zones[4]?.seconds ?? 0)).toBeGreaterThan(470);
    expect(zones[0]?.range).toBe("< 149 bpm");
    expect(zones[4]?.range).toBe("≥ 175 bpm");
  });

  it("draws the route only when asked, and trims its ends by default", async () => {
    const streams = await streamsOf();
    const off = activityProfile(streams, { route: "off" });
    expect(off?.route).toBeUndefined();
    expect(off?.routeOff).toBe(true);
    const full = activityProfile(streams, { route: "on" })?.route;
    const trimmed = activityProfile(streams, { route: "trim" })?.route;
    expect(full?.trimmed).toBe(false);
    expect(trimmed?.trimmed).toBe(true);
    const kept = streams.route?.filter(
      (p) => p.distance_m >= ROUTE_TRIM_M && p.distance_m <= 4000 - ROUTE_TRIM_M
    );
    // Within one point: the last route point is always kept, wherever it falls.
    expect(Math.abs((trimmed?.points.length ?? 0) - (kept?.length ?? 0))).toBeLessThanOrEqual(1);
    expect(trimmed?.points.length ?? 0).toBeLessThan(full?.points.length ?? 0);
    for (const shape of [full, trimmed]) {
      expect(Math.max(shape?.width ?? 0, shape?.height ?? 0)).toBeCloseTo(1);
      for (const [x, y] of shape?.points ?? []) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
        expect(y).toBeLessThanOrEqual(1);
      }
    }
  });

  it("keeps a steady pace off the chart's edges", async () => {
    const streams = await streamsOf();
    const steady: ActivityStreams = {
      ...streams,
      points: streams.points.map((p) => ({ ...p, pace_s_per_km: 300 })),
    };
    const speed = activityProfile(steady, { route: "off" })?.speed;
    const value = 1000 / 300;
    expect((speed?.max ?? 0) - value).toBeCloseTo(value - (speed?.min ?? 0));
    expect((speed?.max ?? 0) - value).toBeGreaterThan(0);
  });

  it("has no elevation chart on flat ground", async () => {
    const streams = await streamsOf();
    const flat: ActivityStreams = {
      ...streams,
      points: streams.points.map((p) => ({ ...p, altitude_m: 650 })),
    };
    expect(activityProfile(flat, { route: "off" })?.altitude).toBeUndefined();
  });

  it("reads one point out for the caption", async () => {
    const profile = activityProfile(await streamsOf(), { route: "off" });
    if (!profile) throw new Error("no profile");
    const last = profileReadout(profile, profile.at.length - 1);
    expect(last.distance).toBe("4.00 km");
    expect(last.pace).toBe("4:00 /km");
    expect(Math.abs((last.hr ?? 0) - 172)).toBeLessThanOrEqual(3);
  });
});
