import { describe, expect, it } from "vitest";
import { activity, session } from "../testing/fixtures";
import type { SessionNote } from "../vault/schema";
import type { LapSummary } from "./activity";
import { activityCard, paceVerdict, withoutTargets } from "./activity-card";

const easy: SessionNote = {
  ...session,
  type: "easy",
  title: "Easy 10 km",
  target_pace_min_s_per_km: 260,
  target_pace_max_s_per_km: 280,
};

/** 2 km warm-up, then 3 × 800 m at 4:15 /km with 400 m jogs at 6:15 /km. */
const intervalLaps: LapSummary[] = [
  { distance_m: 2000, duration_s: 690 },
  { distance_m: 800, duration_s: 204 },
  { distance_m: 400, duration_s: 150 },
  { distance_m: 800, duration_s: 204 },
  { distance_m: 400, duration_s: 150 },
  { distance_m: 800, duration_s: 204 },
];

describe("activityCard", () => {
  it("shows an unplanned run with its numbers and no plan", () => {
    const card = activityCard(activity, undefined, undefined);
    expect(card.plan).toBeUndefined();
    expect(card).toMatchObject({ distance: "10.1 km", time: "45:00", pace: "4:27 /km", hr: 158 });
    expect(card.laps).toBeUndefined();
  });

  it("shows the planned session's targets next to what was run", () => {
    const card = activityCard(activity, undefined, easy);
    expect(card.plan).toEqual({
      title: "Easy 10 km",
      status: "planned",
      targetDistance: "10.0 km",
      targetPace: "4:20–4:40 /km",
      paceVerdict: "on-target",
    });
  });

  it("names the session of a warm-up without holding it against the targets", () => {
    const card = activityCard(activity, intervalLaps, withoutTargets(easy));
    expect(card.plan).toEqual({ title: "Easy 10 km", status: "planned" });
    expect(card.laps?.target).toBeUndefined();
  });

  it("gives no pace verdict when warm-ups or recoveries are part of the average", () => {
    const card = activityCard(activity, intervalLaps, session);
    expect(card.plan?.targetPace).toBe("3:45–3:55 /km");
    expect(card.plan?.paceVerdict).toBeUndefined();
    const threshold = activityCard(activity, intervalLaps, { ...easy, type: "threshold" });
    expect(threshold.plan?.paceVerdict).toBeUndefined();
  });

  it("uses the target time when the session sets no distance", () => {
    const timed: SessionNote = { ...easy, target_duration_s: 3000 };
    delete (timed as { target_distance_m?: number }).target_distance_m;
    expect(activityCard(activity, undefined, timed).plan?.targetTime).toBe("50:00");
  });

  it("holds only the fast laps of an interval session against its target", () => {
    const repeats: SessionNote = {
      ...session,
      target_pace_min_s_per_km: 250,
      target_pace_max_s_per_km: 260,
    };
    const laps = activityCard(activity, intervalLaps, repeats).laps;
    expect(laps?.bars.map((bar) => bar.onTarget)).toEqual([false, true, false, true, false, true]);
    expect(laps?.target).toEqual({ laps: "fast", onTarget: 3, of: 3 });
    expect(laps?.bars[1]).toMatchObject({ distance: "0.80 km", pace: "4:15 /km" });
    expect(laps?.bars.reduce((sum, bar) => sum + bar.share, 0)).toBeCloseTo(1);
  });

  it("holds every lap against the target of a session run at one effort", () => {
    const steadyLaps = [
      { distance_m: 1000, duration_s: 270 },
      { distance_m: 1000, duration_s: 275 },
      { distance_m: 1000, duration_s: 300 },
    ];
    const laps = activityCard(activity, steadyLaps, easy).laps;
    expect(laps?.target).toEqual({ laps: "all", onTarget: 2, of: 3 });
  });

  it("counts every lap when an interval-type run has no clear fast laps", () => {
    const autoLaps = [
      { distance_m: 1000, duration_s: 255 },
      { distance_m: 1000, duration_s: 258 },
    ];
    const laps = activityCard(activity, autoLaps, { ...session, type: "tempo" }).laps;
    expect(laps?.target).toEqual({ laps: "all", onTarget: 0, of: 2 });
  });

  it("draws laps without a band when there is no target pace", () => {
    const laps = activityCard(activity, intervalLaps, undefined).laps;
    expect(laps?.band).toBeUndefined();
    expect(laps?.target).toBeUndefined();
    expect(laps?.bars.every((bar) => !bar.onTarget)).toBe(true);
    expect(laps?.maxSpeed).toBeCloseTo(800 / 204);
    expect(laps?.minSpeed).toBeCloseTo(0.8 * (400 / 150));
  });

  it("draws no chart for fewer than two timed laps", () => {
    const one = [{ distance_m: 10000, duration_s: 2700 }];
    expect(activityCard(activity, one, undefined).laps).toBeUndefined();
    expect(activityCard(activity, [], undefined).laps).toBeUndefined();
  });
});

describe("paceVerdict", () => {
  it("allows a few seconds either side of the range", () => {
    expect(paceVerdict(255, [260, 280])).toBe("on-target");
    expect(paceVerdict(254, [260, 280])).toBe("faster");
    expect(paceVerdict(286, [260, 280])).toBe("slower");
  });
});

describe("activityCard for strength", () => {
  it("shows time and heart rate only, with the session's target time", () => {
    const card = activityCard(
      { ...activity, sport: "strength", distance_m: 0, duration_s: 2400, hr_avg_bpm: 112 },
      undefined,
      { ...session, type: "strength", target_distance_m: undefined, target_duration_s: 2400 }
    );
    expect(card).toMatchObject({ strength: true, time: "40:00", hr: 112 });
    expect(card.plan?.targetTime).toBe("40:00");
    expect(card.pace).toBeUndefined();
    expect(card.laps).toBeUndefined();
  });
});
