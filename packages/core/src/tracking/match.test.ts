import { describe, expect, it } from "vitest";
import { plan, session, activity } from "../testing/fixtures";
import { MemoryStore } from "../testing/memory-store";
import { parseFrontmatter } from "../vault/frontmatter";
import type { SessionNote, ActivityNote } from "../vault/schema";
import { activePlanIds, type MatchInput, matchActivities } from "./match";
import { matchPatches, applyMatchPatches } from "./apply-match";
import { type Entry, noteLink, linkTarget } from "./links";

const PLAN = "spring-half";
const TODAY = "2026-12-20";

const s = (name: string, changes: Partial<SessionNote>): Entry<SessionNote> => [
  `CP/Plans/${PLAN}/${name}.md`,
  { ...session, ...changes },
];
const w = (name: string, changes: Partial<ActivityNote>): Entry<ActivityNote> => {
  const { session: _link, ...rest } = activity;
  return [`CP/Activities/2026/${name}.md`, { ...rest, ...changes }];
};

function input(
  sessions: Entry<SessionNote>[],
  activities: Entry<ActivityNote>[],
  vault: readonly string[] = []
): MatchInput {
  // The vault holds the indexed notes plus `vault`, names given as link targets.
  const known = new Set([
    ...[...sessions, ...activities].flatMap(([path]) => {
      const stem = path.replace(/\.md$/, "");
      return [stem, stem.slice(stem.lastIndexOf("/") + 1)];
    }),
    ...vault,
  ]);
  return {
    sessions,
    activities,
    planIds: new Set([PLAN]),
    today: TODAY,
    noteExists: (target) => known.has(target),
  };
}

describe("links", () => {
  it("writes full-path links and reads aliases, headings and extensions", () => {
    expect(noteLink("CP/Activities/2026/Run.md")).toBe("[[CP/Activities/2026/Run]]");
    expect(linkTarget("[[CP/Activities/2026/Run|my run]]")).toBe("CP/Activities/2026/Run");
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

describe("matchActivities", () => {
  it("pairs an activity with the same-day session closest to its target", () => {
    const sessions = [
      s("a easy", { date: "2026-12-15", type: "easy", target_distance_m: 6000 }),
      s("b long", { date: "2026-12-15", type: "long", target_distance_m: 18000 }),
    ];
    const activities = [w("run", { date: "2026-12-15", distance_m: 17500 })];
    const result = matchActivities(input(sessions, activities));

    expect(result.sessions.map((m) => [m.session.type, m.status, m.activity])).toEqual([
      ["easy", "skipped", undefined],
      ["long", "done", "CP/Activities/2026/run.md"],
    ]);
    expect(result.missed).toEqual([sessions[0]?.[0]]);
    expect(result.unplanned).toEqual([]);
  });

  it("lets the laps decide between two sessions of the same day", () => {
    const sessions = [
      s("a easy", { date: "2026-12-15", type: "easy", target_distance_m: 10000 }),
      s("b intervals", { date: "2026-12-15", type: "intervals", target_distance_m: 10000 }),
    ];
    const activities = [
      w("steady", { date: "2026-12-15", distance_m: 10000, laps: 10 }),
      w("reps", { date: "2026-12-15", distance_m: 10000, laps: 14, structure: "intervals" }),
    ];
    const result = matchActivities(input(sessions, activities));
    expect(result.sessions.map((m) => [m.session.type, m.activity])).toEqual([
      ["easy", "CP/Activities/2026/steady.md"],
      ["intervals", "CP/Activities/2026/reps.md"],
    ]);
  });

  it("ignores session type for an activity without laps", () => {
    const sessions = [
      s("a easy", { date: "2026-12-15", type: "easy", target_distance_m: 6000 }),
      s("b intervals", { date: "2026-12-15", type: "intervals", target_distance_m: 10000 }),
    ];
    const activities = [w("gpx", { date: "2026-12-15", distance_m: 9800, laps: undefined })];
    const result = matchActivities(input(sessions, activities));
    expect(result.sessions.map((m) => m.activity)).toEqual([
      undefined,
      "CP/Activities/2026/gpx.md",
    ]);
  });

  it("leaves an activity the user unlinked out of matching", () => {
    const sessions = [s("a", { date: "2026-12-15", target_distance_m: 10000 })];
    const activities = [w("run", { date: "2026-12-15", distance_m: 10000, unplanned_by: "user" })];
    const result = matchActivities(input(sessions, activities));
    expect(result.sessions.map((m) => [m.status, m.activity])).toEqual([["skipped", undefined]]);
    expect(result.unplanned).toEqual(["CP/Activities/2026/run.md"]);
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
    const activities = [
      w("short", { date: "2026-12-15", distance_m: 7900 }),
      w("long enough", { date: "2026-12-16", duration_s: 2880 }),
    ];
    const statuses = matchActivities(input(sessions, activities)).sessions.map((m) => m.status);
    expect(statuses).toEqual(["partial", "done"]);
  });

  it("keeps hand-written links even when another pair would fit better", () => {
    const sessions = [
      s("easy", {
        date: "2026-12-15",
        target_distance_m: 6000,
        activity: "[[CP/Activities/2026/long]]",
      }),
      s("long", { date: "2026-12-15", target_distance_m: 18000 }),
    ];
    const activities = [
      w("long", { date: "2026-12-15", distance_m: 18000 }),
      w("other", { date: "2026-12-15", distance_m: 6000 }),
    ];
    const result = matchActivities(input(sessions, activities));
    expect(result.sessions.map((m) => [m.activity, m.explicit])).toEqual([
      ["CP/Activities/2026/long.md", true],
      ["CP/Activities/2026/other.md", false],
    ]);
  });

  it("honours a link written on the activity and resolves links by unique file name", () => {
    const sessions = [s("2026-12-15 Long", { date: "2026-12-15" })];
    const activities = [w("run", { date: "2026-12-16", session: "[[2026-12-15 Long]]" })];
    const [match] = matchActivities(input(sessions, activities)).sessions;
    expect(match).toMatchObject({ activity: "CP/Activities/2026/run.md", explicit: true });
  });

  it("lists activities in the plan's dates that no session claims as unplanned", () => {
    const sessions = [
      s("a", { date: "2026-12-15" }),
      s("b", { date: "2026-12-18", status: "done" }),
    ];
    const activities = [
      w("before", { date: "2026-12-01" }),
      w("extra", { date: "2026-12-16" }),
      w("after", { date: "2026-12-30" }),
    ];
    const result = matchActivities(input(sessions, activities));
    expect(result.unplanned).toEqual(["CP/Activities/2026/extra.md"]);
    // A status set by hand without an activity stays.
    expect(result.sessions.map((m) => m.status)).toEqual(["skipped", "done"]);
  });

  it("leaves future sessions planned and ignores other plans", () => {
    const sessions = [
      s("future", { date: "2026-12-22" }),
      s("other", { date: "2026-12-15", plan: "other-plan" }),
    ];
    const result = matchActivities(input(sessions, [w("run", { date: "2026-12-15" })]));
    expect(result.sessions.map((m) => [m.path, m.status])).toEqual([
      [`CP/Plans/${PLAN}/future.md`, "planned"],
    ]);
    expect(result.missed).toEqual([]);
  });

  it("keeps a session the user skipped out of matching, and skipped", () => {
    const sessions = [s("skipped", { date: "2026-12-15", status: "skipped", skipped_by: "user" })];
    const result = matchActivities(input(sessions, [w("run", { date: "2026-12-15" })]));
    expect(result.sessions.map((m) => [m.status, m.activity])).toEqual([["skipped", undefined]]);
    expect(result.unclaimed).toEqual(["CP/Activities/2026/run.md"]);
  });

  it("reverts a session whose linked activity is gone", () => {
    const sessions = [
      s("a", { date: "2026-12-15", status: "done", activity: "[[CP/Activities/2026/gone]]" }),
    ];
    const [match] = matchActivities(input(sessions, [])).sessions;
    expect(match).toMatchObject({ status: "skipped", explicit: false });
  });

  it("never rewrites a link that points at an existing note", () => {
    // A links W1; W1 links B. B may pair with another run, but W1 keeps its link to B.
    const sessions = [
      s("a", { date: "2026-12-15", activity: "[[CP/Activities/2026/w1]]" }),
      s("b", { date: "2026-12-15" }),
    ];
    const activities = [
      w("w1", { date: "2026-12-15", session: `[[CP/Plans/${PLAN}/b]]` }),
      w("w2", { date: "2026-12-15" }),
    ];
    const data = input(sessions, activities);
    const result = matchActivities(data);
    expect(result.sessions.map((m) => m.activity)).toEqual([
      "CP/Activities/2026/w1.md",
      "CP/Activities/2026/w2.md",
    ]);
    expect(matchPatches(data, result, []).map((p) => [p.path, p.changes])).toEqual([
      [`CP/Plans/${PLAN}/a.md`, { status: "done" }],
      [`CP/Plans/${PLAN}/b.md`, { status: "done", activity: "[[CP/Activities/2026/w2]]" }],
      ["CP/Activities/2026/w2.md", { session: `[[CP/Plans/${PLAN}/b]]` }],
    ]);
  });

  it("holds a session whose link is ambiguous or not indexed yet", () => {
    const sessions = [
      s("a", { date: "2026-12-15", activity: "[[run]]" }),
      s("b", { date: "2026-12-16", activity: "[[new run]]" }),
    ];
    const activities = [
      w("run", { date: "2026-12-15" }),
      ["CP/Activities/2027/run.md", { ...activity, date: "2027-01-01" }] as const,
    ];
    const data = input(sessions, activities, ["new run"]);
    const result = matchActivities(data);
    expect(result.sessions.map((m) => [m.status, m.activity])).toEqual([
      ["planned", undefined],
      ["planned", undefined],
    ]);
    expect(result.missed).toEqual([]);
    expect(matchPatches(data, result, [])).toEqual([]);
  });

  it("keeps a status set by hand on a linked session", () => {
    const sessions = [
      s("a", { date: "2026-12-15", status: "partial", activity: "[[CP/Activities/2026/run]]" }),
    ];
    const [match] = matchActivities(input(sessions, [w("run", { date: "2026-12-15" })])).sessions;
    expect(match?.status).toBe("partial");
  });
});

describe("matchPatches", () => {
  it("writes only what changes, in both notes, and drops dead links", () => {
    const sessions = [
      s("a", { date: "2026-12-15", target_distance_m: 10000 }),
      s("b", { date: "2026-12-16", status: "done", activity: "[[gone]]", workout: "[[gone]]" }),
      s("c", { workout: "[[c run]]", date: "2026-12-17", status: "done", activity: "[[c run]]" }),
    ];
    const activities = [
      w("a run", { date: "2026-12-15", distance_m: 10000 }),
      w("c run", { date: "2026-12-17", session: `[[CP/Plans/${PLAN}/c]]` }),
      w("stray", { date: "2026-12-19", session: "[[gone]]" }),
    ];
    const data = input(sessions, activities);
    expect(matchPatches(data, matchActivities(data), [])).toEqual([
      {
        path: `CP/Plans/${PLAN}/a.md`,
        kind: "session",
        changes: { status: "done", activity: "[[CP/Activities/2026/a run]]" },
      },
      {
        path: `CP/Plans/${PLAN}/b.md`,
        kind: "session",
        changes: { status: "skipped", activity: undefined, workout: undefined },
      },
      {
        path: "CP/Activities/2026/a run.md",
        kind: "activity",
        changes: { session: `[[CP/Plans/${PLAN}/a]]` },
      },
      { path: "CP/Activities/2026/stray.md", kind: "activity", changes: { session: undefined } },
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
    const [activityPath, activityNote] = w("run", { date: "2026-12-15" });
    const store = new MemoryStore()
      .seed(sessionPath, { ...sessionNote, felt: "tired" })
      .seed(activityPath, { ...activityNote });
    const data = input([[sessionPath, sessionNote]], [[activityPath, activityNote]]);

    const applied = await applyMatchPatches(store, matchPatches(data, matchActivities(data), []));
    expect(applied).toEqual({ updated: 2, failed: [] });
    const stored = store.notes.get(sessionPath)?.frontmatter;
    expect(stored).toMatchObject({
      felt: "tired",
      status: "done",
      activity: noteLink(activityPath),
    });
    expect(parseFrontmatter(store.notes.get(activityPath)?.frontmatter)).toMatchObject({
      ok: true,
      note: { session: noteLink(sessionPath) },
    });
  });
});

describe("matching by time of day", () => {
  it("pairs each run with the session of its slot on a day with two", () => {
    const result = matchActivities(
      input(
        [
          s("am", { date: "2026-12-15", slot: "morning", target_distance_m: 8000 }),
          s("pm", { date: "2026-12-15", slot: "afternoon", target_distance_m: 8000 }),
        ],
        [
          w("pm-run", { date: "2026-12-15", start: "2026-12-15T18:10:00+01:00", distance_m: 8000 }),
          w("am-run", { date: "2026-12-15", start: "2026-12-15T07:00:00+01:00", distance_m: 8000 }),
        ]
      )
    );
    const pairs = Object.fromEntries(result.sessions.map((m) => [m.path, m.activity]));
    expect(pairs[`CP/Plans/${PLAN}/am.md`]).toBe("CP/Activities/2026/am-run.md");
    expect(pairs[`CP/Plans/${PLAN}/pm.md`]).toBe("CP/Activities/2026/pm-run.md");
  });
});

describe("matching strength", () => {
  it("pairs strength with strength and runs with runs on the same day", () => {
    const result = matchActivities(
      input(
        [
          s("run", { date: "2026-12-15", type: "easy", target_distance_m: 8000 }),
          s("lift", {
            date: "2026-12-15",
            type: "strength",
            target_distance_m: undefined,
            target_pace_min_s_per_km: undefined,
            target_pace_max_s_per_km: undefined,
            target_duration_s: 2400,
          }),
        ],
        [
          w("gym", { date: "2026-12-15", sport: "strength", distance_m: 0, duration_s: 2400 }),
          w("jog", { date: "2026-12-15", distance_m: 8000 }),
        ]
      )
    );
    const pairs = Object.fromEntries(result.sessions.map((m) => [m.path, [m.activity, m.status]]));
    expect(pairs[`CP/Plans/${PLAN}/lift.md`]).toEqual(["CP/Activities/2026/gym.md", "done"]);
    expect(pairs[`CP/Plans/${PLAN}/run.md`]).toEqual(["CP/Activities/2026/jog.md", "done"]);
  });
});

describe("matching several runs to one session", () => {
  const DAY = "2026-12-08";
  const SESSION = `CP/Plans/${PLAN}/race.md`;
  const at = (name: string, time: string, distance_m: number, duration_s: number, more = {}) =>
    w(name, { date: DAY, start: `${DAY}T${time}+01:00`, distance_m, duration_s, ...more });
  const race = (target_distance_m: number, more: Partial<SessionNote> = {}) =>
    s("race", { date: DAY, type: "test", target_distance_m, ...more });
  const warmUp = at("warm-up", "19:43:08", 2043, 802);
  const fiveK = at("5k", "20:03:15", 5014, 1149);
  const coolDown = at("cool-down", "20:46:27", 416, 144);
  const extrasOf = (sessions: Entry<SessionNote>[], activities: Entry<ActivityNote>[]) =>
    matchActivities(input(sessions, activities)).sessions.map((m) => m.extras);

  it("adds the warm-up and cool-down, and judges the sum", () => {
    const result = matchActivities(input([race(10000)], [warmUp, fiveK, coolDown]));
    expect(result.sessions[0]).toMatchObject({
      activity: fiveK[0],
      extras: [coolDown[0], warmUp[0]],
      status: "partial", // 7.5 of 10 km
    });
    expect(result.unclaimed).toEqual([]);
    const shorter = matchActivities(input([race(9000)], [warmUp, fiveK, coolDown]));
    expect(shorter.sessions[0]?.status).toBe("done");
  });

  it("links every run to the session, and a second match changes nothing", () => {
    const sessions = [race(10000)];
    const activities = [warmUp, fiveK, coolDown];
    const data = input(sessions, activities);
    const patches = matchPatches(data, matchActivities(data), []);
    expect(patches.filter((p) => p.kind === "activity").map((p) => p.path)).toHaveLength(3);
    const apply = <N>([path, note]: Entry<N>): Entry<N> => [
      path,
      { ...note, ...patches.find((p) => p.path === path)?.changes },
    ];
    const next = input(sessions.map(apply), activities.map(apply));
    const again = matchActivities(next);
    expect(again.sessions[0]?.extras).toEqual([coolDown[0], warmUp[0]]);
    expect(matchPatches(next, again, [])).toEqual([]);
  });

  it("takes runs up to 60 minutes from the main run", () => {
    const main = at("main", "10:00:00", 10000, 3600);
    expect(extrasOf([race(10000)], [main, at("near", "12:00:00", 1000, 300)])).toEqual([
      ["CP/Activities/2026/near.md"],
    ]);
    expect(extrasOf([race(10000)], [main, at("far", "12:00:01", 1000, 300)])).toEqual([[]]);
  });

  it("leaves out runs without a start, strength and runs the user unlinked", () => {
    const others = [
      w("gpx", { date: DAY, start: undefined, distance_m: 1000 }),
      at("gym", "20:30:00", 0, 1200, { sport: "strength" }),
      at("unlinked", "20:30:00", 1000, 300, { unplanned_by: "user" }),
    ];
    expect(extrasOf([race(5000)], [fiveK, ...others])).toEqual([[]]);
  });

  it("gives each session its own run first, then the nearest one the rest", () => {
    const easy = s("easy", { date: DAY, type: "easy", target_distance_m: 8000 });
    const activities = [warmUp, fiveK, at("jog", "21:00:00", 8000, 2700)];
    const result = matchActivities(input([easy, race(5000)], activities));
    expect(result.sessions.map((m) => [m.activity, m.extras])).toEqual([
      ["CP/Activities/2026/jog.md", []],
      [fiveK[0], [warmUp[0]]],
    ]);
  });

  it("completes a partial session when a run joins later, and keeps it partial otherwise", () => {
    const link = { session: `[[${SESSION.replace(".md", "")}]]` };
    const linked: Entry<ActivityNote> = [fiveK[0], { ...fiveK[1], ...link }];
    const partial = race(7000, { status: "partial", activity: noteLink(fiveK[0]) });
    const joined = matchActivities(input([partial], [linked, warmUp]));
    expect(joined.sessions[0]?.status).toBe("done");
    const settled = matchActivities(
      input([partial], [linked, [warmUp[0], { ...warmUp[1], ...link }]])
    );
    expect(settled.sessions[0]).toMatchObject({ status: "partial", extras: [warmUp[0]] });
  });

  it("makes the longest linked run the main one when the session has none", () => {
    const link = { session: `[[${SESSION.replace(".md", "")}]]` };
    const runs = [warmUp, fiveK].map(([path, note]) => [path, { ...note, ...link }] as const);
    expect(matchActivities(input([race(7000)], runs)).sessions[0]).toMatchObject({
      activity: fiveK[0],
      extras: [warmUp[0]],
      status: "done",
    });
  });
});
