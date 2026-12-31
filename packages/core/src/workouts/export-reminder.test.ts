import { describe, expect, it } from "vitest";
import type { PlanNote, SessionNote } from "../vault/schema";
import { exportReminder, readExportRecord } from "./export-reminder";
import { exportWorkouts } from "./export-workouts";

const TODAY = "2026-12-22";
/** Two weeks from TODAY end on 2027-01-04; the last run in them is earlier. */
const LAST_COVERED = "2027-01-04";
const LAST_RUN = "2026-12-30";
const PLAN: PlanNote = {
  clearpace: 1,
  kind: "plan",
  id: "half",
  name: "Half",
  race_distance: "half",
  race_date: "2027-02-14",
  method: "own",
  authored: "user",
};
type Session = [string, SessionNote];
const session = (path: string, date: string, changes: Partial<SessionNote> = {}): Session => [
  path,
  {
    clearpace: 1,
    kind: "session",
    plan: "half",
    date,
    type: "easy",
    title: "Easy",
    target_distance_m: 7000,
    authored: "user",
    status: "planned",
    ...changes,
  },
];
const FIRST = session("a.md", "2026-12-24");
const SECOND = session("b.md", "2026-12-30");
const LATER = session("c.md", "2027-01-10");
const PLANNED = [FIRST, SECOND, LATER];
const { record } = exportWorkouts([PLAN], PLANNED, TODAY, "two-weeks");
const remind = (sessions: Session[], today = TODAY, plans = [PLAN]) =>
  exportReminder(record, plans, sessions, today);
const changed = { kind: "changed", lastRun: LAST_RUN };

describe("exportReminder", () => {
  it("is quiet while the export matches the plan", () => {
    expect(remind(PLANNED)).toBeUndefined();
  });

  it.each<[string, Session[]]>([
    ["edited", [session("a.md", "2026-12-24", { target_distance_m: 8000 }), SECOND, LATER]],
    ["renamed", [session("a.md", "2026-12-24", { title: "Steady" }), SECOND, LATER]],
    ["moved within the export", [session("a.md", "2026-12-26"), SECOND, LATER]],
    ["moved past its end", [session("a.md", "2027-01-08"), SECOND, LATER]],
    ["added", [...PLANNED, session("d.md", "2026-12-28")]],
    ["deleted", [SECOND, LATER]],
  ])("notices a run that was %s", (_, sessions) => {
    expect(remind(sessions)).toEqual(changed);
  });

  it.each(["done", "partial", "skipped"] as const)("ignores a run that is %s", (status) => {
    expect(remind([session("a.md", "2026-12-24", { status }), SECOND, LATER])).toBeUndefined();
  });

  it("ignores past runs, strength, and changes after the export ends", () => {
    expect(remind([SECOND, LATER], "2026-12-25")).toBeUndefined();
    expect(
      remind([
        ...PLANNED,
        session("d.md", "2026-12-28", { type: "strength", target_duration_s: 3000 }),
        session("e.md", "2027-01-12"),
      ])
    ).toBeUndefined();
  });

  it("says when the export is about to end, and when it has", () => {
    expect(remind(PLANNED, "2027-01-01")).toBeUndefined();
    expect(remind(PLANNED, "2027-01-02")).toEqual({ kind: "ending", lastRun: LAST_RUN });
    expect(remind(PLANNED, LAST_COVERED)).toEqual({ kind: "ending", lastRun: LAST_RUN });
    expect(remind(PLANNED, "2027-01-05")).toEqual({ kind: "ended", lastRun: LAST_RUN });
  });

  it("is quiet at the end when no runs are left, or the plan is over", () => {
    expect(remind([FIRST, SECOND], "2027-01-02")).toBeUndefined();
    expect(remind([FIRST, SECOND], "2027-01-05")).toBeUndefined();
    expect(remind(PLANNED, "2027-01-05", [{ ...PLAN, race_date: "2026-12-20" }])).toBeUndefined();
  });
});

describe("readExportRecord", () => {
  it("reads back what was saved", () => {
    expect(readExportRecord(JSON.parse(JSON.stringify(record)))).toEqual(record);
  });

  it.each([
    null,
    undefined,
    "x",
    {},
    { until: "soon", workouts: [] },
    { until: TODAY },
    { until: TODAY, workouts: [] },
  ])("reads damaged data as no record: %j", (raw) => {
    expect(readExportRecord(raw)).toBeNull();
  });
});
