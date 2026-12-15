import { describe, expect, it } from "vitest";
import { plan, session, workout } from "../testing/fixtures";
import { MemoryStore } from "../testing/memory-store";
import { parseFrontmatter } from "../vault/frontmatter";
import type { SessionNote, WorkoutNote } from "../vault/schema";
import {
  activePlanIds,
  applyMatchPatches,
  type Entry,
  linkTarget,
  type MatchInput,
  matchPatches,
  matchWorkouts,
  noteLink,
} from "./match";

const PLAN = "half-marathon-2027";
const TODAY = "2026-12-20";

const s = (name: string, changes: Partial<SessionNote>): Entry<SessionNote> => [
  `CP/Plans/${PLAN}/${name}.md`,
  { ...session, ...changes },
];
const w = (name: string, changes: Partial<WorkoutNote>): Entry<WorkoutNote> => {
  const { session: _link, ...rest } = workout;
  return [`CP/Workouts/2026/${name}.md`, { ...rest, ...changes }];
};

function input(
  sessions: Entry<SessionNote>[],
  workouts: Entry<WorkoutNote>[],
  vault: readonly string[] = []
): MatchInput {
  // The vault holds the indexed notes plus `vault`, names given as link targets.
  const known = new Set([
    ...[...sessions, ...workouts].flatMap(([path]) => {
      const stem = path.replace(/\.md$/, "");
      return [stem, stem.slice(stem.lastIndexOf("/") + 1)];
    }),
    ...vault,
  ]);
  return {
    sessions,
    workouts,
    planIds: new Set([PLAN]),
    today: TODAY,
    noteExists: (target) => known.has(target),
  };
}

describe("links", () => {
  it("writes full-path links and reads aliases, headings and extensions", () => {
    expect(noteLink("CP/Workouts/2026/Run.md")).toBe("[[CP/Workouts/2026/Run]]");
    expect(linkTarget("[[CP/Workouts/2026/Run|my run]]")).toBe("CP/Workouts/2026/Run");
    expect(linkTarget("[[Run.md#Laps]]")).toBe("Run");
    expect(linkTarget("Run")).toBe("Run");
  });
});

describe("activePlanIds", () => {
  it("keeps plans until a week after the race", () => {
    const old = { ...plan, id: "old", race_date: "2026-12-12" };
    const past = { ...plan, id: "past", race_date: "2026-12-14" };
    expect(activePlanIds([plan, old, past], TODAY)).toEqual(new Set([plan.id, "past"]));
  });
});

describe("matchWorkouts", () => {
  it("pairs a workout with the same-day session closest to its target", () => {
    const sessions = [
      s("a easy", { date: "2026-12-15", type: "easy", target_distance_m: 6000 }),
      s("b long", { date: "2026-12-15", type: "long", target_distance_m: 18000 }),
    ];
    const workouts = [w("run", { date: "2026-12-15", distance_m: 17500 })];
    const result = matchWorkouts(input(sessions, workouts));

    expect(result.sessions.map((m) => [m.session.type, m.status, m.workout])).toEqual([
      ["easy", "skipped", undefined],
      ["long", "done", "CP/Workouts/2026/run.md"],
    ]);
    expect(result.missed).toEqual([sessions[0]?.[0]]);
    expect(result.unplanned).toEqual([]);
  });

  it("lets the laps decide between two sessions of the same day", () => {
    const sessions = [
      s("a easy", { date: "2026-12-15", type: "easy", target_distance_m: 10000 }),
      s("b intervals", { date: "2026-12-15", type: "intervals", target_distance_m: 10000 }),
    ];
    const workouts = [
      w("steady", { date: "2026-12-15", distance_m: 10000, laps: 10 }),
      w("reps", { date: "2026-12-15", distance_m: 10000, laps: 14, structure: "intervals" }),
    ];
    const result = matchWorkouts(input(sessions, workouts));
    expect(result.sessions.map((m) => [m.session.type, m.workout])).toEqual([
      ["easy", "CP/Workouts/2026/steady.md"],
      ["intervals", "CP/Workouts/2026/reps.md"],
    ]);
  });

  it("ignores session type for a workout without laps", () => {
    const sessions = [
      s("a easy", { date: "2026-12-15", type: "easy", target_distance_m: 6000 }),
      s("b intervals", { date: "2026-12-15", type: "intervals", target_distance_m: 10000 }),
    ];
    const workouts = [w("gpx", { date: "2026-12-15", distance_m: 9800, laps: undefined })];
    const result = matchWorkouts(input(sessions, workouts));
    expect(result.sessions.map((m) => m.workout)).toEqual([undefined, "CP/Workouts/2026/gpx.md"]);
  });

  it("leaves a workout the user unlinked out of matching", () => {
    const sessions = [s("a", { date: "2026-12-15", target_distance_m: 10000 })];
    const workouts = [w("run", { date: "2026-12-15", distance_m: 10000, unplanned_by: "user" })];
    const result = matchWorkouts(input(sessions, workouts));
    expect(result.sessions.map((m) => [m.status, m.workout])).toEqual([["skipped", undefined]]);
    expect(result.unplanned).toEqual(["CP/Workouts/2026/run.md"]);
  });

  it("marks a run under 80% of the target partial, by distance then duration", () => {
    const sessions = [
      s("a", { date: "2026-12-15", target_distance_m: 10000 }),
      s("b", {
        date: "2026-12-16",
        target_distance_m: undefined,
        target_duration_s: 3600,
      }),
    ];
    const workouts = [
      w("short", { date: "2026-12-15", distance_m: 7900 }),
      w("long enough", { date: "2026-12-16", duration_s: 2880 }),
    ];
    const statuses = matchWorkouts(input(sessions, workouts)).sessions.map((m) => m.status);
    expect(statuses).toEqual(["partial", "done"]);
  });

  it("keeps hand-written links even when another pair would fit better", () => {
    const sessions = [
      s("easy", {
        date: "2026-12-15",
        target_distance_m: 6000,
        workout: "[[CP/Workouts/2026/long]]",
      }),
      s("long", { date: "2026-12-15", target_distance_m: 18000 }),
    ];
    const workouts = [
      w("long", { date: "2026-12-15", distance_m: 18000 }),
      w("other", { date: "2026-12-15", distance_m: 6000 }),
    ];
    const result = matchWorkouts(input(sessions, workouts));
    expect(result.sessions.map((m) => [m.workout, m.explicit])).toEqual([
      ["CP/Workouts/2026/long.md", true],
      ["CP/Workouts/2026/other.md", false],
    ]);
  });

  it("honours a link written on the workout and resolves links by unique file name", () => {
    const sessions = [s("2026-12-15 Long", { date: "2026-12-15" })];
    const workouts = [w("run", { date: "2026-12-16", session: "[[2026-12-15 Long]]" })];
    const [match] = matchWorkouts(input(sessions, workouts)).sessions;
    expect(match).toMatchObject({ workout: "CP/Workouts/2026/run.md", explicit: true });
  });

  it("lists workouts in the plan's dates that no session claims as unplanned", () => {
    const sessions = [
      s("a", { date: "2026-12-15" }),
      s("b", { date: "2026-12-18", status: "done" }),
    ];
    const workouts = [
      w("before", { date: "2026-12-01" }),
      w("extra", { date: "2026-12-16" }),
      w("after", { date: "2026-12-30" }),
    ];
    const result = matchWorkouts(input(sessions, workouts));
    expect(result.unplanned).toEqual(["CP/Workouts/2026/extra.md"]);
    // A status set by hand without a workout stays.
    expect(result.sessions.map((m) => m.status)).toEqual(["skipped", "done"]);
  });

  it("leaves future sessions planned and ignores other plans", () => {
    const sessions = [
      s("future", { date: "2026-12-22" }),
      s("other", { date: "2026-12-15", plan: "other-plan" }),
    ];
    const result = matchWorkouts(input(sessions, [w("run", { date: "2026-12-15" })]));
    expect(result.sessions.map((m) => [m.path, m.status])).toEqual([
      [`CP/Plans/${PLAN}/future.md`, "planned"],
    ]);
    expect(result.missed).toEqual([]);
  });

  it("keeps a session the user skipped out of matching, and skipped", () => {
    const sessions = [s("skipped", { date: "2026-12-15", status: "skipped", skipped_by: "user" })];
    const result = matchWorkouts(input(sessions, [w("run", { date: "2026-12-15" })]));
    expect(result.sessions.map((m) => [m.status, m.workout])).toEqual([["skipped", undefined]]);
    expect(result.unclaimed).toEqual(["CP/Workouts/2026/run.md"]);
  });

  it("reverts a session whose linked workout is gone", () => {
    const sessions = [
      s("a", { date: "2026-12-15", status: "done", workout: "[[CP/Workouts/2026/gone]]" }),
    ];
    const [match] = matchWorkouts(input(sessions, [])).sessions;
    expect(match).toMatchObject({ status: "skipped", explicit: false });
  });

  it("never rewrites a link that points at an existing note", () => {
    // A links W1; W1 links B. B may pair with another run, but W1 keeps its link to B.
    const sessions = [
      s("a", { date: "2026-12-15", workout: "[[CP/Workouts/2026/w1]]" }),
      s("b", { date: "2026-12-15" }),
    ];
    const workouts = [
      w("w1", { date: "2026-12-15", session: `[[CP/Plans/${PLAN}/b]]` }),
      w("w2", { date: "2026-12-15" }),
    ];
    const data = input(sessions, workouts);
    const result = matchWorkouts(data);
    expect(result.sessions.map((m) => m.workout)).toEqual([
      "CP/Workouts/2026/w1.md",
      "CP/Workouts/2026/w2.md",
    ]);
    expect(matchPatches(data, result).map((p) => [p.path, p.changes])).toEqual([
      [`CP/Plans/${PLAN}/a.md`, { status: "done" }],
      [`CP/Plans/${PLAN}/b.md`, { status: "done", workout: "[[CP/Workouts/2026/w2]]" }],
      ["CP/Workouts/2026/w2.md", { session: `[[CP/Plans/${PLAN}/b]]` }],
    ]);
  });

  it("holds a session whose link is ambiguous or not indexed yet", () => {
    const sessions = [
      s("a", { date: "2026-12-15", workout: "[[run]]" }),
      s("b", { date: "2026-12-16", workout: "[[new run]]" }),
    ];
    const workouts = [
      w("run", { date: "2026-12-15" }),
      ["CP/Workouts/2027/run.md", { ...workout, date: "2027-01-01" }] as const,
    ];
    const data = input(sessions, workouts, ["new run"]);
    const result = matchWorkouts(data);
    expect(result.sessions.map((m) => [m.status, m.workout])).toEqual([
      ["planned", undefined],
      ["planned", undefined],
    ]);
    expect(result.missed).toEqual([]);
    expect(matchPatches(data, result)).toEqual([]);
  });

  it("keeps a status set by hand on a linked session", () => {
    const sessions = [
      s("a", { date: "2026-12-15", status: "partial", workout: "[[CP/Workouts/2026/run]]" }),
    ];
    const [match] = matchWorkouts(input(sessions, [w("run", { date: "2026-12-15" })])).sessions;
    expect(match?.status).toBe("partial");
  });
});

describe("matchPatches", () => {
  it("writes only what changes, in both notes, and drops dead links", () => {
    const sessions = [
      s("a", { date: "2026-12-15", target_distance_m: 10000 }),
      s("b", { date: "2026-12-16", status: "done", workout: "[[gone]]" }),
      s("c", { date: "2026-12-17", status: "done", workout: "[[c run]]" }),
    ];
    const workouts = [
      w("a run", { date: "2026-12-15", distance_m: 10000 }),
      w("c run", { date: "2026-12-17", session: `[[CP/Plans/${PLAN}/c]]` }),
      w("stray", { date: "2026-12-19", session: "[[gone]]" }),
    ];
    const data = input(sessions, workouts);
    expect(matchPatches(data, matchWorkouts(data))).toEqual([
      {
        path: `CP/Plans/${PLAN}/a.md`,
        kind: "session",
        changes: { status: "done", workout: "[[CP/Workouts/2026/a run]]" },
      },
      {
        path: `CP/Plans/${PLAN}/b.md`,
        kind: "session",
        changes: { status: "skipped", workout: undefined },
      },
      {
        path: "CP/Workouts/2026/a run.md",
        kind: "workout",
        changes: { session: `[[CP/Plans/${PLAN}/a]]` },
      },
      { path: "CP/Workouts/2026/stray.md", kind: "workout", changes: { session: undefined } },
    ]);
  });

  it("goes on past a note that refuses the change", async () => {
    const store = new MemoryStore().seed("CP/ok.md", { ...session });
    const result = await applyMatchPatches(store, [
      { path: "CP/missing.md", kind: "session", changes: { status: "done" } },
      { path: "CP/ok.md", kind: "session", changes: { status: "done" } },
    ]);
    expect(result.updated).toBe(1);
    expect(result.failed.map((f) => f.path)).toEqual(["CP/missing.md"]);
    expect(store.notes.get("CP/ok.md")?.frontmatter).toMatchObject({ status: "done" });
  });

  it("applies the patches through patchNote, keeping user keys", async () => {
    const [sessionPath, sessionNote] = s("a", { date: "2026-12-15" });
    const [workoutPath, workoutNote] = w("run", { date: "2026-12-15" });
    const store = new MemoryStore()
      .seed(sessionPath, { ...sessionNote, felt: "tired" })
      .seed(workoutPath, { ...workoutNote });
    const data = input([[sessionPath, sessionNote]], [[workoutPath, workoutNote]]);

    const applied = await applyMatchPatches(store, matchPatches(data, matchWorkouts(data)));
    expect(applied).toEqual({ updated: 2, failed: [] });
    const stored = store.notes.get(sessionPath)?.frontmatter;
    expect(stored).toMatchObject({ felt: "tired", status: "done", workout: noteLink(workoutPath) });
    expect(parseFrontmatter(store.notes.get(workoutPath)?.frontmatter)).toMatchObject({
      ok: true,
      note: { session: noteLink(sessionPath) },
    });
  });
});
