import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { trainingPaces } from "../paces/vdot";
import { activity, session } from "../testing/fixtures";
import type { ActivityNote, SessionNote } from "../vault/schema";
import { harderThanPlanned, intensitySplit, isHardRun, splitText } from "./intensity";
import { shownStatus } from "./session-status";

const limits = { paces: trainingPaces(50).value, hrThresholdBpm: 165 };
const [, easyFast] = limits.paces.easy_s_per_km;
const run = (changes: Partial<ActivityNote> = {}): ActivityNote => ({
  ...activity,
  distance_m: 10_000,
  pace_s_per_km: easyFast + 10,
  hr_avg_bpm: 140,
  ...changes,
});
const planned = (type: SessionNote["type"], target_distance_m = 10_000): SessionNote => ({
  ...session,
  type,
  target_distance_m,
});

describe("harderThanPlanned", () => {
  it("flags easy sessions run too fast or at threshold heart rate", () => {
    expect(harderThanPlanned(planned("easy"), run(), limits)).toBe(false);
    expect(harderThanPlanned(planned("long"), run({ pace_s_per_km: easyFast * 0.9 }), limits)).toBe(
      true
    );
    expect(harderThanPlanned(planned("easy"), run({ hr_avg_bpm: 166 }), limits)).toBe(true);
  });

  it("never flags hard sessions, nor anything without limits", () => {
    const fast = run({ pace_s_per_km: 200, hr_avg_bpm: 180 });
    expect(harderThanPlanned(planned("intervals"), fast, limits)).toBe(false);
    expect(harderThanPlanned(planned("easy"), fast, {})).toBe(false);
    expect(isHardRun(fast, {})).toBe(false);
    expect(isHardRun(fast, limits)).toBe(true);
  });
});

describe("intensitySplit", () => {
  it("shares the distance between easy and hard sessions, planned and done", () => {
    const split = intensitySplit(
      [
        { session: planned("easy", 30_000), activity: run({ distance_m: 20_000 }) },
        { session: planned("easy", 0), activity: run(), harder: true },
        // The warm-up recorded apart belongs to the hard session.
        {
          session: planned("intervals"),
          activity: run({ distance_m: 8000 }),
          extras: [run({ distance_m: 2000 })],
        },
      ],
      [{ activity: run({ distance_m: 5000 }) }, { activity: run({ distance_m: 5000 }), hard: true }]
    );
    expect(split.planned).toBeCloseTo(30 / 40);
    expect(split.done).toBeCloseTo(25 / 50);
  });

  it("leaves strength out and says nothing without distance", () => {
    const lift = run({ sport: "strength", distance_m: 0 });
    expect(
      intensitySplit([{ session: planned("strength"), activity: lift }], [{ activity: lift }])
    ).toEqual({});
  });
});

describe("splitText and shownStatus", () => {
  it("shows the halves that are known", () => {
    const t = createTranslator();
    expect(splitText({ planned: 0.8, done: 0.755 }, t)).toBe("Easy running 76%, planned 80%");
    expect(splitText({ done: 1 }, t)).toBe("Easy running 100%");
    expect(splitText({ planned: 0.8 }, t)).toBe("Easy running planned: 80%");
    expect(splitText({}, t)).toBeUndefined();
  });

  it("calls only a finished session harder than planned", () => {
    const item = { path: "a.md", session: planned("easy"), harder: true };
    expect(shownStatus({ ...item, status: "done" })).toBe("harder");
    expect(shownStatus({ ...item, status: "partial" })).toBe("partial");
  });

  it("tells a session the runner skipped from one that was missed", () => {
    const missed = planned("easy");
    const skipped = { ...missed, skipped_by: "user" as const };
    expect(shownStatus({ status: "skipped", session: missed })).toBe("missed");
    expect(shownStatus({ status: "skipped", session: skipped })).toBe("skipped");
  });
});
