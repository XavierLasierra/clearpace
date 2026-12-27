import { describe, expect, it } from "vitest";
import { activity, plan, session } from "../testing/fixtures";
import type { ActivityNote, PlanNote, SessionNote } from "../vault/schema";
import {
  type CalendarShow,
  calendarEntries,
  calendarPlans,
  calendarWeeks,
  entrySlot,
  visibleEntries,
} from "./calendar";
import { activePlanIds, type MatchInput, matchActivities } from "./match";
import { doneTotal } from "./session-runs";
import type { Entry } from "./links";

const TODAY = "2026-12-16";
const past: PlanNote = { ...plan, id: "10k-2026", name: "10K 2026", race_date: "2026-10-04" };
const plans: Entry<PlanNote>[] = [
  ["CP/Plans/hm/HM.md", plan],
  ["CP/Plans/10k/10K.md", past],
];
const s = (date: string, changes: Partial<SessionNote> = {}): Entry<SessionNote> => [
  `CP/Plans/${changes.plan ?? plan.id}/${date}.md`,
  { ...session, date, ...changes },
];
const w = (date: string, changes: Partial<ActivityNote> = {}): Entry<ActivityNote> => [
  `CP/Activities/${date}.md`,
  { ...activity, date, ...changes },
];

function build(sessions: Entry<SessionNote>[], activities: Entry<ActivityNote>[]) {
  const input: MatchInput = {
    sessions,
    activities,
    planIds: activePlanIds(
      plans.map(([, p]) => p),
      TODAY
    ),
    today: TODAY,
  };
  return { input, entries: calendarEntries(input, matchActivities(input)) };
}

describe("calendarPlans", () => {
  it("orders plans by race date and marks the active ones", () => {
    const active = activePlanIds(
      plans.map(([, p]) => p),
      TODAY
    );
    expect(calendarPlans(plans, active).map((p) => [p.id, p.color, p.active])).toEqual([
      ["10k-2026", 0, false],
      ["spring-half", 1, true],
    ]);
  });
});

describe("calendarEntries", () => {
  it("merges a session with its matched run and lists unplanned runs", () => {
    const { entries } = build(
      [s("2026-12-15", { target_distance_m: 10000 })],
      [w("2026-12-15", { distance_m: 10100 }), w("2026-12-16", { distance_m: 5000 })]
    );
    expect(entries.map((e) => [e.kind, e.date, e.kind === "session" ? e.status : "-"])).toEqual([
      ["session", "2026-12-15", "done"],
      ["run", "2026-12-16", "-"],
    ]);
    const first = entries[0];
    expect(first?.kind === "session" && first.activity?.distance_m).toBe(10100);
  });

  it("shows a past plan's sessions with the status and run saved in their notes", () => {
    const { entries } = build(
      [
        s("2026-09-20", {
          plan: past.id,
          status: "done",
          activity: "[[CP/Activities/2026-09-20]]",
        }),
        s("2026-09-22", { plan: past.id, status: "planned" }),
      ],
      [w("2026-09-20", { distance_m: 8000, session: "[[CP/Plans/10k-2026/2026-09-20]]" })]
    );
    expect(entries.map((e) => [e.kind, e.kind === "session" ? e.status : "-"])).toEqual([
      ["session", "done"],
      ["session", "planned"],
    ]);
    const first = entries[0];
    expect(first?.kind === "session" && first.activity?.distance_m).toBe(8000);
  });

  it("sums every run of a session, in active and past plans", () => {
    const link = { session: "[[CP/Plans/10k-2026/2026-09-20]]" };
    const { entries } = build(
      [
        s("2026-09-20", { plan: past.id, activity: "[[CP/Activities/2026-09-20]]" }),
        s("2026-12-15", { target_distance_m: 5000 }),
      ],
      [
        w("2026-09-20", { distance_m: 8000, ...link }),
        [
          "CP/Activities/warm-up.md",
          { ...activity, date: "2026-09-20", distance_m: 2000, ...link },
        ],
        w("2026-12-15", { distance_m: 5000 }),
        [
          "CP/Activities/cool-down.md",
          { ...activity, start: "2026-12-15T08:30:00+01:00", distance_m: 1000 },
        ],
      ]
    );
    expect(entries.map((e) => e.kind === "session" && doneTotal(e)?.distance_m)).toEqual([
      10000, 6000,
    ]);
  });

  it("keeps sessions of two overlapping plans apart", () => {
    const other = "marathon-2027";
    const { entries } = build(
      [s("2026-12-15"), s("2026-12-15", { plan: other, title: "Long run" })],
      []
    );
    expect(entries.map((e) => (e.kind === "session" ? e.session.plan : "-")).sort()).toEqual([
      "marathon-2027",
      "spring-half",
    ]);
  });
});

describe("calendarWeeks", () => {
  it("covers whole Monday weeks across a month, gaps included", () => {
    // November 2026 starts on a Sunday and ends on a Monday.
    const weeks = calendarWeeks([], [], [], "2026-11-01", "2026-11-30");
    expect(weeks.map((x) => x.volume.week_start)).toEqual([
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
    ]);
  });

  it("counts every run in the week, whatever entries are shown", () => {
    const { input, entries } = build(
      [s("2026-12-15", { target_distance_m: 10000 })],
      [w("2026-12-15", { distance_m: 10100 }), w("2026-12-16", { distance_m: 5000 })]
    );
    const runsOnly = entries.filter((e) => e.kind === "run");
    const [week] = calendarWeeks(
      runsOnly,
      input.sessions.map(([, x]) => x),
      input.activities.map(([, x]) => x),
      "2026-12-14",
      "2026-12-20"
    );
    expect(week?.entries).toHaveLength(1);
    expect(week?.volume.actual_distance_m).toBe(15100);
    expect(week?.volume.planned_distance_m).toBe(10000);
  });
});

describe("visibleEntries", () => {
  const { entries } = build(
    [
      s("2026-12-14", { target_distance_m: 10000 }),
      s("2026-12-15", { plan: "marathon-2027", title: "Long run" }),
    ],
    [w("2026-12-14", { distance_m: 10100 }), w("2026-12-16", { distance_m: 5000 })]
  );
  const shown = (show: CalendarShow, hidden: string[] = []) =>
    visibleEntries(entries, show, new Set(hidden)).map((e) => [e.kind, e.date]);

  it("shows only sessions, or only what was run", () => {
    expect(shown("sessions")).toEqual([
      ["session", "2026-12-14"],
      ["session", "2026-12-15"],
    ]);
    expect(shown("runs")).toEqual([
      ["session", "2026-12-14"],
      ["run", "2026-12-16"],
    ]);
  });

  it("hides a hidden plan's sessions but keeps unplanned runs", () => {
    expect(shown("all", ["marathon-2027"])).toEqual([
      ["session", "2026-12-14"],
      ["run", "2026-12-16"],
    ]);
  });
});

describe("entrySlot", () => {
  it("uses the session's slot, then its run's start time, then the morning", () => {
    const { entries } = build(
      [
        s("2026-12-14", { slot: "afternoon" }),
        s("2026-12-15"),
        s("2026-12-16", { title: "No run yet" }),
      ],
      [
        w("2026-12-15", { start: "2026-12-15T17:30:00+01:00" }),
        w("2026-12-17", { start: "2026-12-17T13:00:00+01:00" }),
      ]
    );
    expect(entries.map((e) => [e.date, entrySlot(e)])).toEqual([
      ["2026-12-14", "afternoon"],
      ["2026-12-15", "afternoon"],
      ["2026-12-16", "morning"],
      ["2026-12-17", "afternoon"],
    ]);
  });
});
