import { describe, expect, it } from "vitest";
import { plan, session, activity } from "../testing/fixtures";
import type { PlanNote, SessionNote, ActivityNote } from "../vault/schema";
import { currentWeek } from "./current-week";
import { activePlanIds, type Entry, type MatchInput, matchActivities } from "./match";

const TODAY = "2026-12-16"; // a Wednesday; the week runs 2026-12-14 to 2026-12-20
const plans: Entry<PlanNote>[] = [["CP/Plans/hm/HM.md", plan]];
const s = (date: string, changes: Partial<SessionNote> = {}): Entry<SessionNote> => [
  `CP/Plans/hm/${date}.md`,
  { ...session, date, ...changes },
];
const w = (date: string, changes: Partial<ActivityNote> = {}): Entry<ActivityNote> => [
  `CP/Activities/${date}.md`,
  { ...activity, date, ...changes },
];

function run(sessions: Entry<SessionNote>[], activities: Entry<ActivityNote>[], today = TODAY) {
  const input: MatchInput = {
    sessions,
    activities,
    planIds: activePlanIds(
      plans.map(([, p]) => p),
      today
    ),
    today,
  };
  return currentWeek(plans, input, matchActivities(input));
}

describe("currentWeek", () => {
  it("shows this week's sessions with matched status and volume", () => {
    const week = run(
      [
        s("2026-12-13"),
        s("2026-12-14", { target_distance_m: 10000 }),
        s("2026-12-15", { target_distance_m: 8000 }),
        s("2026-12-18", { target_distance_m: 16000 }),
      ],
      [w("2026-12-14", { distance_m: 10100 }), w("2026-12-16", { distance_m: 5000 })]
    );
    expect(week?.planPath).toBe("CP/Plans/hm/HM.md");
    expect(week?.sessions.map((x) => [x.session.date, x.status, x.activity?.distance_m])).toEqual([
      ["2026-12-14", "done", 10100],
      ["2026-12-15", "skipped", undefined],
      ["2026-12-18", "planned", undefined],
    ]);
    expect(week?.week).toMatchObject({
      week_start: "2026-12-14",
      planned_distance_m: 34000,
      actual_distance_m: 15100,
      activities: 2,
    });
    expect(week?.unplanned).toBe(1);
  });

  it("lists every week of the plan, gaps included, with planned against done", () => {
    const week = run(
      [
        s("2026-12-08", { target_distance_m: 6000 }),
        s("2026-12-15", { target_distance_m: 8000 }),
        s("2026-12-31", { target_distance_m: 21100 }),
      ],
      [w("2026-12-08", { distance_m: 6200 }), w("2026-12-03", { distance_m: 9999 })]
    );
    expect(
      week?.weeks.map((x) => [
        x.volume.week_start,
        x.volume.planned_distance_m,
        x.volume.actual_distance_m,
        x.sessions.map((y) => y.status),
      ])
    ).toEqual([
      ["2026-12-07", 6000, 6200, ["done"]],
      ["2026-12-14", 8000, 0, ["skipped"]],
      ["2026-12-21", 0, 0, []],
      ["2026-12-28", 21100, 0, ["planned"]],
    ]);
  });

  it("lists one week for a one-session plan and ignores sessions after race day", () => {
    const week = run([s("2026-12-15"), s("2031-01-01")], []);
    expect(week?.weeks.map((x) => x.volume.week_start)).toEqual(["2026-12-14"]);
  });

  it("returns an empty week when the plan has nothing this week", () => {
    const week = run([s("2027-01-05")], []);
    expect(week?.sessions).toEqual([]);
    expect(week?.week).toMatchObject({ week_start: "2026-12-14", planned_distance_m: 0 });
  });

  it("prefers the next race over one that just finished", () => {
    const done: Entry<PlanNote> = [
      "CP/Plans/10k/10K.md",
      { ...plan, id: "10k", race_date: "2026-12-13" },
    ];
    const both = [...plans, done];
    const input: MatchInput = {
      sessions: [
        s("2026-12-15"),
        ["CP/Plans/10k/x.md", { ...session, date: "2026-12-15", plan: "10k" }],
      ],
      activities: [],
      planIds: activePlanIds(
        both.map(([, p]) => p),
        TODAY
      ),
      today: TODAY,
    };
    expect(currentWeek(both, input, matchActivities(input))?.plan.id).toBe(plan.id);
  });

  it("is undefined without an active plan", () => {
    expect(run([s("2026-12-14")], [], "2027-03-01")).toBeUndefined();
    expect(run([], [])).toBeUndefined();
  });
});
