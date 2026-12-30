import { describe, expect, it } from "vitest";
import { activity, plan, session } from "../testing/fixtures";
import type { ActivityNote, PlanNote, SessionNote } from "../vault/schema";
import { matchPatches } from "./apply-match";
import { type Entry, stripMarkdown } from "./links";
import { type MatchInput, matchActivities } from "./match";
import { planPaths } from "./plan-links";

const PLAN_PATH = "CP/Plans/spring-half/Spring Half.md";
const PLAN_LINK = "[[CP/Plans/spring-half/Spring Half]]";
const PLANS: Entry<PlanNote>[] = [[PLAN_PATH, plan]];

const s = (name: string, changes: Partial<SessionNote> = {}): Entry<SessionNote> => [
  `CP/Plans/${name}.md`,
  { ...session, ...changes },
];
const gym = (changes: Partial<ActivityNote> = {}): Entry<ActivityNote> => [
  "CP/Activities/gym.md",
  { ...activity, date: "2026-12-17", sport: "strength", distance_m: 0, ...changes },
];

function patch(
  sessions: Entry<SessionNote>[],
  activities: Entry<ActivityNote>[],
  plans: Entry<PlanNote>[] = PLANS
) {
  const known = new Set([...sessions, ...activities, ...plans].map(([p]) => stripMarkdown(p)));
  const input: MatchInput = {
    sessions,
    activities,
    planIds: new Set(plans.map(([, p]) => p.id)),
    today: "2026-12-20",
    noteExists: (target) => known.has(target),
  };
  return matchPatches(input, matchActivities(input), plans);
}

/** The changes to the gym note, next to one session on 15 December. */
const gymChanges = (changes: Partial<ActivityNote>, plans = PLANS) =>
  patch([s("a", { plan_note: PLAN_LINK })], [gym(changes)], plans).find(
    (p) => p.kind === "activity"
  )?.changes;

describe("links to the plan note", () => {
  it("links sessions and activities no session claims, once", () => {
    const sessions = [s("a"), s("b", { date: "2026-12-22" })];
    const run: Entry<ActivityNote> = ["CP/Activities/run.md", activity];
    const activities = [run, gym()];
    const patches = patch(sessions, activities);
    const links = Object.fromEntries(patches.map((p) => [p.path, p.changes.plan_note]));
    expect(links).toEqual({
      "CP/Plans/a.md": PLAN_LINK,
      "CP/Plans/b.md": PLAN_LINK,
      "CP/Activities/run.md": undefined,
      "CP/Activities/gym.md": PLAN_LINK,
    });
    const apply = <N>([path, note]: Entry<N>): Entry<N> => [
      path,
      { ...note, ...patches.find((p) => p.path === path)?.changes },
    ];
    expect(patch(sessions.map(apply), activities.map(apply))).toEqual([]);
  });

  it("links activities from the first session to the race, both included", () => {
    expect(gymChanges({ date: "2026-12-14" })).toBeUndefined();
    expect(gymChanges({ date: "2026-12-15" })).toEqual({ plan_note: PLAN_LINK });
    expect(gymChanges({ date: plan.race_date })).toEqual({ plan_note: PLAN_LINK });
    expect(gymChanges({ date: "2027-02-15" })).toBeUndefined();
  });

  it("leaves out an activity the user unlinked", () => {
    expect(gymChanges({ unplanned_by: "user" })).toBeUndefined();
  });

  it("keeps a link written by hand, and repairs or removes one whose note is gone", () => {
    expect(gymChanges({ plan_note: "[[CP/Plans/a]]" })).toBeUndefined();
    expect(gymChanges({ plan_note: "[[gone]]" })).toEqual({ plan_note: PLAN_LINK });
    expect(gymChanges({ plan_note: "[[gone]]", date: "2027-03-01" })).toEqual({
      plan_note: undefined,
    });
    expect(patch([s("a", { plan_note: "[[gone]]", status: "skipped" })], [])).toEqual([
      { path: "CP/Plans/a.md", kind: "session", changes: { plan_note: PLAN_LINK } },
    ]);
  });

  it("picks the plan that races first when several fit", () => {
    const tenK: Entry<PlanNote> = [
      "CP/Plans/10k/10K.md",
      { ...plan, id: "ten-k", race_date: "2026-12-31" },
    ];
    const sessions = [s("a"), s("b", { plan: "ten-k" })];
    const patches = patch(sessions, [gym()], [...PLANS, tenK]);
    expect(patches.find((p) => p.kind === "activity")?.changes).toEqual({
      plan_note: "[[CP/Plans/10k/10K]]",
    });
  });

  it("uses the shortest path when a sync copy repeats a plan's id", () => {
    const copy: Entry<PlanNote> = ["CP/Plans/spring-half/Spring Half (conflict).md", plan];
    expect(planPaths([copy, ...PLANS]).get(plan.id)).toBe(PLAN_PATH);
  });
});
