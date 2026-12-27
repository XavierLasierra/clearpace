import { describe, expect, it } from "vitest";
import { session, activity } from "../testing/fixtures";
import type { SessionNote, ActivityNote } from "../vault/schema";
import { weeklyVolume } from "./weekly";
import { weekStart } from "./dates";

const { target_distance_m: _unusedTargetDistance, ...sessionWithoutTargets } = session;

function makeSession(
  date: string,
  overrides: Partial<Omit<SessionNote, "clearpace" | "kind" | "date">> = {}
): SessionNote {
  return {
    ...sessionWithoutTargets,
    date,
    ...overrides,
  };
}

function makeActivity(
  date: string,
  overrides: Partial<Omit<ActivityNote, "clearpace" | "kind" | "date">> = {}
): ActivityNote {
  return {
    ...activity,
    date,
    ...overrides,
  };
}

describe("weekStart", () => {
  it("returns the same date when given a Monday", () => {
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
  });

  it("returns the previous Monday when given a Sunday", () => {
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
  });

  it("returns the Monday of the week for a mid-week day", () => {
    expect(weekStart("2026-12-16")).toBe("2026-12-14");
  });

  it("crosses month, leap-year, and year boundaries", () => {
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
    expect(weekStart("2024-03-01")).toBe("2024-02-26");
  });

  it("rejects invalid dates", () => {
    expect(() => weekStart("2026-02-30")).toThrow(RangeError);
    expect(() => weekStart("not-a-date")).toThrow(RangeError);
  });
});

describe("weeklyVolume", () => {
  it("returns [] for empty input", () => {
    expect(weeklyVolume([], [])).toEqual([]);
  });

  it("sums planned and actual volume per week and ignores missing session targets", () => {
    const sessions: SessionNote[] = [
      makeSession("2026-12-14", {
        target_distance_m: 8000,
        target_duration_s: 2400,
        status: "done",
      }),
      makeSession("2026-12-16", {
        target_distance_m: 12000,
        status: "partial",
      }),
      makeSession("2026-12-18", {
        target_duration_s: 1800,
        status: "planned",
      }),
      makeSession("2026-12-20", {
        status: "skipped",
      }),
    ];
    const activities: ActivityNote[] = [
      makeActivity("2026-12-14", {
        distance_m: 8150,
        duration_s: 2430,
        session: "[[2026-12-14]]",
      }),
      makeActivity("2026-12-19", {
        distance_m: 5000,
        duration_s: 1600,
      }),
    ];

    expect(weeklyVolume(sessions, activities)).toEqual([
      {
        week_start: "2026-12-14",
        planned_distance_m: 20000,
        planned_duration_s: 4200,
        actual_distance_m: 13150,
        actual_duration_s: 4030,
        sessions: { planned: 1, done: 1, partial: 1, skipped: 1 },
        activities: 2,
      },
    ]);
  });

  it("fills gap weeks with zeros and sorts ascending across year boundaries", () => {
    const sessions: SessionNote[] = [
      makeSession("2027-01-06", { target_distance_m: 10000, status: "planned" }),
      makeSession("2026-12-17", { target_distance_m: 5000, status: "done" }),
    ];
    const activities: ActivityNote[] = [
      makeActivity("2026-12-30", { distance_m: 7500, duration_s: 2200 }),
    ];

    expect(weeklyVolume(sessions, activities)).toEqual([
      {
        week_start: "2026-12-14",
        planned_distance_m: 5000,
        planned_duration_s: 0,
        actual_distance_m: 0,
        actual_duration_s: 0,
        sessions: { planned: 0, done: 1, partial: 0, skipped: 0 },
        activities: 0,
      },
      {
        week_start: "2026-12-21",
        planned_distance_m: 0,
        planned_duration_s: 0,
        actual_distance_m: 0,
        actual_duration_s: 0,
        sessions: { planned: 0, done: 0, partial: 0, skipped: 0 },
        activities: 0,
      },
      {
        week_start: "2026-12-28",
        planned_distance_m: 0,
        planned_duration_s: 0,
        actual_distance_m: 7500,
        actual_duration_s: 2200,
        sessions: { planned: 0, done: 0, partial: 0, skipped: 0 },
        activities: 1,
      },
      {
        week_start: "2027-01-04",
        planned_distance_m: 10000,
        planned_duration_s: 0,
        actual_distance_m: 0,
        actual_duration_s: 0,
        sessions: { planned: 1, done: 0, partial: 0, skipped: 0 },
        activities: 0,
      },
    ]);
  });
});

describe("weeklyVolume with strength", () => {
  it("leaves strength out of distance, time and the run count, but counts its status", () => {
    const [week] = weeklyVolume(
      [{ ...session, type: "strength", target_distance_m: undefined, target_duration_s: 2400 }],
      [
        { ...activity, date: "2026-12-15", distance_m: 8000, duration_s: 2400 },
        { ...activity, date: "2026-12-15", sport: "strength", distance_m: 0, duration_s: 2400 },
      ]
    );
    expect(week).toMatchObject({
      planned_duration_s: 0,
      actual_distance_m: 8000,
      actual_duration_s: 2400,
      activities: 1,
      sessions: { planned: 1 },
    });
  });
});
