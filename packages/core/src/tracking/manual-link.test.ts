import { describe, expect, it } from "vitest";
import { session, workout } from "../testing/fixtures";
import type { SessionNote, WorkoutNote } from "../vault/schema";
import { linkPatches, unlinkPatches } from "./manual-link";
import type { Entry } from "./match";

const s = (name: string, changes: Partial<SessionNote>): Entry<SessionNote> => [
  `CP/Plans/p/${name}.md`,
  { ...session, ...changes },
];
const w = (name: string, changes: Partial<WorkoutNote>): Entry<WorkoutNote> => {
  const { session: _link, ...rest } = workout;
  return [`CP/Workouts/${name}.md`, { ...rest, ...changes }];
};

describe("linkPatches", () => {
  it("links both notes and clears the links each one had before", () => {
    const sessions = [
      s("old", { workout: "[[CP/Workouts/run]]", status: "done" }),
      s("new", { workout: "[[CP/Workouts/other]]", status: "skipped", skipped_by: "user" }),
    ];
    const workouts = [
      w("run", { session: "[[CP/Plans/p/old]]", unplanned_by: "user" }),
      w("other", { session: "[[CP/Plans/p/new]]" }),
    ];
    const patches = linkPatches({ sessions, workouts }, "CP/Workouts/run.md", "CP/Plans/p/new.md");
    expect(patches).toEqual([
      {
        path: "CP/Plans/p/old.md",
        kind: "session",
        changes: { workout: undefined, status: "planned" },
      },
      { path: "CP/Workouts/other.md", kind: "workout", changes: { session: undefined } },
      {
        path: "CP/Workouts/run.md",
        kind: "workout",
        changes: { session: "[[CP/Plans/p/new]]", unplanned_by: undefined },
      },
      {
        path: "CP/Plans/p/new.md",
        kind: "session",
        changes: { workout: "[[CP/Workouts/run]]", status: "planned", skipped_by: undefined },
      },
    ]);
  });
});

describe("unlinkPatches", () => {
  it("frees the session and keeps the workout out of matching", () => {
    const sessions = [s("a", { workout: "[[run]]", status: "done" })];
    const workouts = [w("run", { session: "[[CP/Plans/p/a]]" })];
    expect(unlinkPatches({ sessions, workouts }, "CP/Workouts/run.md")).toEqual([
      {
        path: "CP/Plans/p/a.md",
        kind: "session",
        changes: { workout: undefined, status: "planned" },
      },
      {
        path: "CP/Workouts/run.md",
        kind: "workout",
        changes: { session: undefined, unplanned_by: "user" },
      },
    ]);
  });
});
