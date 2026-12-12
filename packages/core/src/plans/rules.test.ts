import { describe, expect, it } from "vitest";
import { HIGDON_PLANS, OWNER_HALF_2027 } from "../testing/reference-plans";
import { checkPlan, type PlanShape, type PlanWeek, type RuleId } from "./rules";

const week = (km: number, long = km / 4, hard = 1): PlanWeek => ({
  distance_m: km * 1000,
  long_run_m: long * 1000,
  hard_sessions: hard,
});
/** A sound 12-week half: build with a down week every fourth week, then a two-week taper. */
const sound: PlanShape = {
  race_distance: "half",
  weeks: [30, 33, 36, 30, 36, 40, 43, 36, 43, 46, 30, 20].map((km) => week(km)),
};
const failures = (plan: PlanShape): RuleId[] =>
  checkPlan(plan)
    .filter((f) => f.level === "fail")
    .map((f) => f.rule);

describe("checkPlan", () => {
  it.each(HIGDON_PLANS)("passes the reference plan $name", ({ plan }) => {
    expect(failures(plan)).toEqual([]);
  });

  it("flags only week 2 of the owner's plan, where the long run is 13 of 23 km", () => {
    const findings = checkPlan(OWNER_HALF_2027.plan);
    const fails = findings.filter((f) => f.level === "fail");
    expect(fails.map((f) => [f.rule, f.week])).toEqual([["long-run-share", 2]]);
    // Expected warnings: weeks 11-13 read as a three-week taper with a 37% cut.
    expect(findings.filter((f) => f.rule.startsWith("taper")).map((f) => f.rule)).toEqual([
      "taper-length",
      "taper-volume",
    ]);
  });

  it("refuses an empty plan and impossible values", () => {
    expect(() => checkPlan({ race_distance: "5k", weeks: [] })).toThrow(RangeError);
    expect(() => checkPlan({ ...sound, weeks: [week(Number.NaN)] })).toThrow(RangeError);
    expect(() => checkPlan({ ...sound, weeks: [week(-1)] })).toThrow(RangeError);
  });

  it("flags a jump up from a week with no running", () => {
    const weeks = [week(0, 0, 0), week(40), week(20)];
    expect(failures({ race_distance: "5k", weeks })).toContain("volume-progression");
  });

  it.each([
    [36, 12.6, undefined],
    [36, 12.7, "warn"],
    [36, 19.8, "warn"],
    [36, 19.9, "fail"],
  ])("grades a %s km week with a %s km long run at the boundary", (km, long, level) => {
    const weeks = [...sound.weeks];
    weeks[2] = week(km, long);
    const finding = checkPlan({ ...sound, weeks }).find((f) => f.rule === "long-run-share");
    expect(finding?.level).toBe(level);
  });

  it.each([
    [33, undefined],
    [33.1, undefined],
    [38.6, "warn"],
    [46, "fail"],
  ])("grades a rise from 30 to %s km in week 2", (km, level) => {
    const weeks = [...sound.weeks];
    weeks[1] = week(km);
    const finding = checkPlan({ ...sound, weeks }).find((f) => f.rule === "volume-progression");
    expect(finding?.level).toBe(level);
  });

  it("passes a sound plan without warnings", () => {
    expect(checkPlan(sound)).toEqual([]);
  });

  it("fails a week far above the highest week so far", () => {
    const weeks = [...sound.weeks];
    weeks[5] = week(60);
    expect(failures({ ...sound, weeks })).toContain("volume-progression");
  });

  it("lets small plans add a few kilometres without a warning", () => {
    const small: PlanShape = { race_distance: "5k", weeks: [8, 12, 4].map((km) => week(km)) };
    expect(checkPlan(small).map((f) => f.rule)).not.toContain("volume-progression");
  });

  it("fails long plans that build too long without a down week", () => {
    const weeks = [30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 30, 20].map((km) => week(km));
    expect(failures({ ...sound, weeks })).toContain("down-weeks");
  });

  it("grades the long run's share of the week", () => {
    const weeks = [...sound.weeks];
    weeks[1] = week(33, 14);
    weeks[2] = week(36, 20);
    const findings = checkPlan({ ...sound, weeks }).filter((f) => f.rule === "long-run-share");
    expect(findings.map((f) => [f.week, f.level])).toEqual([
      [2, "warn"],
      [3, "fail"],
    ]);
  });

  it("grades hard sessions per week and back-to-back hard days", () => {
    const weeks = [...sound.weeks];
    weeks[0] = { ...week(30, 7.5, 3), hard_days: [1, 2, 5] };
    weeks[1] = week(33, 8, 4);
    const findings = checkPlan({ ...sound, weeks });
    expect(findings.map((f) => [f.rule, f.level, f.week])).toEqual([
      ["hard-sessions", "warn", 1],
      ["hard-sessions", "fail", 2],
      ["hard-spacing", "warn", 1],
    ]);
  });

  it("checks taper length by distance and its volume cut", () => {
    const noTaper = { ...sound, weeks: [...sound.weeks.slice(0, -2), week(50)] };
    expect(failures(noTaper)).toContain("taper-length");

    const marathon: PlanShape = { race_distance: "marathon", weeks: sound.weeks.slice(0, -1) };
    expect(checkPlan(marathon).map((f) => [f.rule, f.level])).toContainEqual([
      "taper-length",
      "warn",
    ]);

    const tooSharp = { ...sound, weeks: [...sound.weeks.slice(0, -2), week(4), week(2)] };
    expect(failures(tooSharp)).toContain("taper-volume");
  });
});
