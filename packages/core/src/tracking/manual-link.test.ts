import { describe, expect, it } from "vitest";
import { session, activity } from "../testing/fixtures";
import type { SessionNote, ActivityNote } from "../vault/schema";
import { linkPatches, unlinkPatches } from "./manual-link";
import type { Entry } from "./match";

const s = (name: string, changes: Partial<SessionNote>): Entry<SessionNote> => [
  `CP/Plans/p/${name}.md`,
  { ...session, ...changes },
];
const w = (name: string, changes: Partial<ActivityNote>): Entry<ActivityNote> => {
  const { session: _link, ...rest } = activity;
  return [`CP/Activities/${name}.md`, { ...rest, ...changes }];
};

describe("linkPatches", () => {
  it("links both notes and clears the links each one had before", () => {
    const sessions = [
      s("old", { activity: "[[CP/Activities/run]]", status: "done" }),
      s("new", { activity: "[[CP/Activities/other]]", status: "skipped", skipped_by: "user" }),
    ];
    const activities = [
      w("run", { session: "[[CP/Plans/p/old]]", unplanned_by: "user" }),
      w("other", { session: "[[CP/Plans/p/new]]" }),
    ];
    const patches = linkPatches(
      { sessions, activities },
      "CP/Activities/run.md",
      "CP/Plans/p/new.md"
    );
    expect(patches).toEqual([
      {
        path: "CP/Plans/p/old.md",
        kind: "session",
        changes: { activity: undefined, status: "planned" },
      },
      { path: "CP/Activities/other.md", kind: "activity", changes: { session: undefined } },
      {
        path: "CP/Activities/run.md",
        kind: "activity",
        changes: { session: "[[CP/Plans/p/new]]", unplanned_by: undefined },
      },
      {
        path: "CP/Plans/p/new.md",
        kind: "session",
        changes: { activity: "[[CP/Activities/run]]", status: "planned", skipped_by: undefined },
      },
    ]);
  });
});

describe("unlinkPatches", () => {
  it("frees the session and keeps the activity out of matching", () => {
    const sessions = [s("a", { activity: "[[run]]", status: "done" })];
    const activities = [w("run", { session: "[[CP/Plans/p/a]]" })];
    expect(unlinkPatches({ sessions, activities }, "CP/Activities/run.md")).toEqual([
      {
        path: "CP/Plans/p/a.md",
        kind: "session",
        changes: { activity: undefined, status: "planned" },
      },
      {
        path: "CP/Activities/run.md",
        kind: "activity",
        changes: { session: undefined, unplanned_by: "user" },
      },
    ]);
  });
});
