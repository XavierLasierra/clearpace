import { describe, expect, it } from "vitest";
import { session, activity } from "../testing/fixtures";
import type { SessionNote, ActivityNote } from "../vault/schema";
import { linkPatches, unlinkPatches } from "./manual-link";
import type { Entry } from "./links";

const s = (name: string, changes: Partial<SessionNote>): Entry<SessionNote> => [
  `CP/Plans/p/${name}.md`,
  { ...session, ...changes },
];
const w = (name: string, changes: Partial<ActivityNote>): Entry<ActivityNote> => {
  const { session: _link, ...rest } = activity;
  return [`CP/Activities/${name}.md`, { ...rest, ...changes }];
};

describe("linkPatches", () => {
  it("moves a run to a session that has one already, which keeps its main run", () => {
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
      {
        path: "CP/Activities/run.md",
        kind: "activity",
        changes: { session: "[[CP/Plans/p/new]]", unplanned_by: undefined },
      },
      {
        path: "CP/Plans/p/new.md",
        kind: "session",
        changes: { status: "planned", skipped_by: undefined },
      },
    ]);
  });
});

describe("linkPatches to a session without a run", () => {
  it("makes the run its main run", () => {
    const patches = linkPatches(
      { sessions: [s("a", {})], activities: [w("run", {})] },
      "CP/Activities/run.md",
      "CP/Plans/p/a.md"
    );
    expect(patches[1]?.changes).toEqual({
      activity: "[[CP/Activities/run]]",
      status: "planned",
      skipped_by: undefined,
    });
  });
});

describe("unlinkPatches", () => {
  it("resets the status when an extra run is unlinked, keeping the main run", () => {
    const sessions = [s("a", { activity: "[[run]]", status: "done" })];
    const activities = [
      w("run", { session: "[[CP/Plans/p/a]]" }),
      w("cool-down", { session: "[[CP/Plans/p/a]]" }),
    ];
    const patches = unlinkPatches({ sessions, activities }, "CP/Activities/cool-down.md");
    expect(patches[0]).toEqual({
      path: "CP/Plans/p/a.md",
      kind: "session",
      changes: { status: "planned" },
    });
  });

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
        changes: { session: undefined, plan_note: undefined, unplanned_by: "user" },
      },
    ]);
  });
});
