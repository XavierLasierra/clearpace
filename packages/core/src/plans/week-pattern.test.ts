import { describe, expect, it } from "vitest";
import { defaultWeekPattern, planDay, weekdayOf, weekPatternIssues } from "./week-pattern";

describe("week pattern", () => {
  it("reads the weekday of a date and places it in a week that ends on race day", () => {
    expect(weekdayOf("2027-03-14")).toBe("sun");
    expect(weekdayOf("2027-03-15")).toBe("mon");
    expect(planDay("sun", "sun")).toBe(6);
    expect(planDay("mon", "sun")).toBe(0);
    expect(planDay("sun", "sat")).toBe(0);
  });

  it("suggests the generator's usual week for a Sunday race", () => {
    expect(defaultWeekPattern("sun", 5, 2, 1)).toEqual({
      run: ["mon", "tue", "thu", "fri", "sun"],
      long: "sun",
      hard: ["tue", "thu"],
      strength: ["tue"],
    });
    expect(defaultWeekPattern("sat", 3, 0).run).toEqual(["mon", "wed", "sat"]);
  });

  it("reports a long run, hard day or strength day that cannot be planned", () => {
    const week = { run: ["tue", "thu", "sun"], long: "sun", hard: ["tue"], strength: [] } as const;
    expect(weekPatternIssues(week)).toEqual([]);
    expect(weekPatternIssues({ ...week, long: "sat" }).map((i) => i.key)).toEqual([
      "plan.input.long-day",
    ]);
    expect(weekPatternIssues({ ...week, hard: ["sun"] }).map((i) => i.key)).toEqual([
      "plan.input.hard-days",
    ]);
    expect(weekPatternIssues({ ...week, hard: ["wed"] }).map((i) => i.key)).toEqual([
      "plan.input.hard-days",
    ]);
    expect(weekPatternIssues({ ...week, strength: ["sun"] }).map((i) => i.key)).toEqual([
      "plan.input.strength-days",
    ]);
  });
});
