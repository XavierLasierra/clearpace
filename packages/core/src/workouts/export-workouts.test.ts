import { describe, expect, it } from "vitest";
import type { PlanNote, SessionNote } from "../vault/schema";
import { exportWorkouts, isWorkoutExport } from "./export-workouts";
import { encodeWorkoutFit } from "./workout-fit";

const TODAY = "2026-12-22";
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
const session = (changes: Partial<SessionNote> = {}): [string, SessionNote] => {
  const note: SessionNote = {
    clearpace: 1,
    kind: "session",
    plan: "half",
    date: "2026-12-24",
    type: "easy",
    title: "Easy 🎄",
    target_distance_m: 7000,
    authored: "user",
    status: "planned",
    ...changes,
  };
  return [`Plans/${note.date} ${note.title}.md`, note];
};
const names = (...sessions: Array<[string, SessionNote]>) =>
  exportWorkouts([PLAN], sessions, TODAY, "two-weeks").files.map((f) => f.name);

describe("exportWorkouts", () => {
  it("exports planned runs of the next two weeks with their calendar", () => {
    expect(
      names(
        session({ date: "2026-12-21" }),
        session({ date: TODAY }),
        session({ date: "2027-01-04", type: "race", title: "10K" }),
        session({ date: "2027-01-05" }),
        session({ status: "done" }),
        session({ status: "skipped" }),
        session({ type: "strength", target_duration_s: 3000 }),
        session({ plan: "other" })
      )
    ).toEqual(["2026-12-22-easy.fit", "2027-01-04-10k.fit", "schedule.fit"]);
  });

  it.each([
    ["two-weeks", "2027-01-04", "2027-01-05"],
    ["four-weeks", "2027-01-18", "2027-01-19"],
    ["plan", "2027-02-14", "2027-02-15"],
  ] as const)("reaches as far as asked: %s", (range, lastDate, until) => {
    const dates = ["2027-02-14", "2027-01-18", "2027-01-19", "2027-01-04", "2027-01-05"];
    const result = exportWorkouts(
      [PLAN],
      dates.map((date) => session({ date })),
      TODAY,
      range
    );
    expect(result.lastDate).toBe(lastDate);
    expect(result.record.until).toBe(until);
    expect(result.record.workouts).toHaveLength(result.workouts);
  });

  it("turns a session without steps into one step from its targets", () => {
    const [path, note] = session({
      target_pace_min_s_per_km: 330,
      target_pace_max_s_per_km: 360,
    });
    expect(exportWorkouts([PLAN], [[path, note]], TODAY, "two-weeks").files[0]?.bytes).toEqual(
      encodeWorkoutFit({
        id: path,
        name: note.title,
        date: note.date,
        steps: [{ kind: "run", distance_m: 7000, pace_min_s_per_km: 330, pace_max_s_per_km: 360 }],
      })
    );
  });

  it("reports sessions with nothing to run, and writes no calendar for none", () => {
    const [path, { target_distance_m: _none, ...note }] = session();
    expect(exportWorkouts([PLAN], [[path, note]], TODAY, "two-weeks")).toMatchObject({
      files: [],
      workouts: 0,
      lastDate: undefined,
      skipped: ["Easy 🎄"],
    });
  });

  it("keeps file names apart, and recognises only its own", () => {
    const files = names(session(), session({ title: "Easy" }));
    expect(files).toEqual(["2026-12-24-easy.fit", "2026-12-24-easy-2.fit", "schedule.fit"]);
    expect(files.every(isWorkoutExport)).toBe(true);
    expect(isWorkoutExport("my workout.fit")).toBe(false);
  });
});
