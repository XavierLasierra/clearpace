import { addDays, daysBetween, DAYS_PER_WEEK, weekStart } from "../tracking/dates";
import { noteLink } from "../tracking/links";
import { sessionNotePath, type VaultLayout } from "../vault/paths";
import { isStrength, type PlanNote, type SessionNote, type SessionSlot } from "../vault/schema";
import { parseFrontmatter } from "../vault/frontmatter";
import { type NotePatch, patchNote, renameNote, type Store } from "../vault/store";
import { HARD_SESSION_TYPES } from "./methods";
import { expandSteps, type WorkoutItem } from "../workouts/workout";
import { checkPlan, type PlanShape, type PlanWeek, type RuleFinding } from "./rules";

/** What the user may change on a session by hand. */
export interface SessionChanges {
  readonly date?: string;
  readonly target_distance_m?: number;
  /** [fastest, slowest] s/km, or null to clear the target pace. */
  readonly pace_s_per_km?: readonly [number, number] | null;
  readonly status?: "planned" | "skipped";
  /** The time of day, or null for any time. */
  readonly slot?: SessionSlot | null;
  /** The workout's steps, or null to clear them. */
  readonly steps?: readonly WorkoutItem[] | null;
  /** Path of the library workout with these steps; new steps without it drop the link. */
  readonly workoutPath?: string | undefined;
}

/** Which parts of a session can be edited; the form and the AI tools follow the same limits. */
export interface EditableParts {
  /** Its date, swapping and skipping: the goal race stays on the plan's race date. */
  readonly schedule: boolean;
  /** Its pace and steps: strength is measured in time, so neither applies. */
  readonly running: boolean;
  /** Its distance: with steps, the steps set it. */
  readonly distance: boolean;
}

export function editableParts(session: Pick<SessionNote, "type" | "steps">): EditableParts {
  const running = session.type !== "strength";
  return {
    schedule: session.type !== "race",
    running,
    distance: running && session.steps === undefined,
  };
}

/** The session as `editSession` would leave it, without writing; throws when it is not valid. */
export function sessionWithChanges(session: SessionNote, changes: SessionChanges): SessionNote {
  const next = parseFrontmatter({ ...session, ...patchFor(changes) });
  if (!next.ok || next.note.kind !== "session") {
    throw new RangeError(
      !next.ok && next.reason === "invalid" ? next.issues.join("; ") : "not a session"
    );
  }
  return next.note;
}

/**
 * Applies a hand edit and marks the session `authored: user`, so a recalculation keeps it.
 * A new date renames the note first, so a failed write never leaves a date and a file name
 * that disagree. Skipping sets `skipped_by: user`; un-skipping clears it. Returns the path.
 */
export async function editSession(
  store: Store,
  layout: VaultLayout,
  path: string,
  changes: SessionChanges
): Promise<string> {
  const current = parseFrontmatter(await store.readFrontmatter(path));
  if (!current.ok || current.note.kind !== "session") {
    throw new Error(`${path} is not a ClearPace session note.`);
  }
  const session = current.note;
  let target = path;
  if (changes.date !== undefined && changes.date !== session.date) {
    target = await renameNote(
      store,
      path,
      sessionNotePath(layout, session.plan, changes.date, session.title)
    );
  }
  await patchNote(store, target, "session", patchFor(changes));
  return target;
}

function patchFor({
  pace_s_per_km: pace,
  status,
  slot,
  steps,
  workoutPath,
  ...rest
}: SessionChanges): NotePatch<"session"> {
  return {
    ...rest,
    ...(steps === undefined
      ? {}
      : steps === null
        ? { steps: undefined }
        : { steps: [...steps], ...targetFrom(steps) }),
    ...(steps === undefined
      ? {}
      : { workout: workoutPath === undefined ? undefined : noteLink(workoutPath) }),
    ...(slot === undefined ? {} : { slot: slot ?? undefined }),
    ...(pace === undefined
      ? {}
      : pace === null
        ? { target_pace_min_s_per_km: undefined, target_pace_max_s_per_km: undefined }
        : { target_pace_min_s_per_km: pace[0], target_pace_max_s_per_km: pace[1] }),
    ...(status === undefined
      ? {}
      : { status, skipped_by: status === "skipped" ? ("user" as const) : undefined }),
    authored: "user",
  };
}

/**
 * The session's target from its steps when they measure it exactly: their distance when every
 * step has one, their time when every step has one. Otherwise the target stays as it was.
 */
function targetFrom(steps: readonly WorkoutItem[]): NotePatch<"session"> {
  const all = expandSteps(steps);
  const sum = (values: ReadonlyArray<number | undefined>): number | undefined =>
    values.every((v) => v !== undefined) ? values.reduce((a, b) => a + b, 0) : undefined;
  const distance = sum(all.map((s) => s.distance_m));
  if (distance !== undefined) return { target_distance_m: distance, target_duration_s: undefined };
  const duration = sum(all.map((s) => s.duration_s));
  if (duration !== undefined) return { target_duration_s: duration, target_distance_m: undefined };
  return {};
}

/**
 * Swaps the dates of two sessions; both become hand-edited. Notes with the same title would
 * take each other's file names, so one moves through a free temporary name. Returns the new
 * paths of A and B.
 */
export async function swapSessions(
  store: Store,
  layout: VaultLayout,
  [pathA, a]: readonly [string, SessionNote],
  [pathB, b]: readonly [string, SessionNote]
): Promise<[string, string]> {
  const parked = await renameNote(store, pathB, pathB.replace(/\.md$/, " (moving).md"));
  const newA = await renameNote(store, pathA, sessionNotePath(layout, a.plan, b.date, a.title));
  const newB = await renameNote(store, parked, sessionNotePath(layout, b.plan, a.date, b.title));
  await patchNote(store, newA, "session", { date: b.date, authored: "user" });
  await patchNote(store, newB, "session", { date: a.date, authored: "user" });
  return [newA, newB];
}

const MAX_CHECKED_WEEKS = 60;

/**
 * The plan as its notes stand, for the safety rules: in weeks that end on race day, like the
 * generator's, so race week is whole. Sessions the user skipped are left out, and so is the
 * goal race. Undefined without sessions.
 */
export function planShapeFromNotes(
  plan: PlanNote,
  sessions: readonly SessionNote[]
): PlanShape | undefined {
  return notesShape(plan, sessions)?.shape;
}

/**
 * Safety-rule findings for a plan's notes; empty without sessions. `week_start` is the Monday
 * of the calendar week in which the finding's week ends, where the plan view shows it.
 */
export function checkPlanNotes(
  plan: PlanNote,
  sessions: readonly SessionNote[]
): Array<RuleFinding & { readonly week_start: string }> {
  const result = notesShape(plan, sessions);
  if (!result) return [];
  return checkPlan(result.shape).map((finding) => ({
    ...finding,
    week_start: weekStart(addDays(result.start, finding.week * DAYS_PER_WEEK - 1)),
  }));
}

function notesShape(
  plan: PlanNote,
  sessions: readonly SessionNote[]
): { shape: PlanShape; start: string } | undefined {
  // A session the user skipped is out of the plan; one missed (skipped by matching) is not.
  const kept = sessions.filter(
    (s) => s.plan === plan.id && s.skipped_by !== "user" && s.date <= plan.race_date
  );
  const first = kept.map((s) => s.date).sort()[0];
  if (first === undefined) return undefined;
  // A date typed years off would make thousands of weeks; the check stops at a long plan.
  const weekCount = Math.min(
    MAX_CHECKED_WEEKS,
    Math.ceil((daysBetween(first, plan.race_date) + 1) / DAYS_PER_WEEK)
  );
  const start = addDays(plan.race_date, -weekCount * DAYS_PER_WEEK + 1);
  const weeks: PlanWeek[] = [];
  for (let w = 0; w < weekCount; w++) {
    const from = addDays(start, w * DAYS_PER_WEEK);
    const to = addDays(from, DAYS_PER_WEEK);
    const inWeek = kept.filter((s) => s.date >= from && s.date < to);
    const runs = inWeek.filter((s) => s.type !== "race" && !isStrength(s));
    const hard = inWeek.filter((s) => HARD_SESSION_TYPES.has(s.type));
    weeks.push({
      distance_m: runs.reduce((sum, s) => sum + (s.target_distance_m ?? 0), 0),
      long_run_m: Math.max(0, ...runs.map((s) => s.target_distance_m ?? 0)),
      runs: runs.length,
      hard_sessions: hard.length,
      hard_days: hard.map((s) => daysBetween(start, s.date)),
    });
  }
  return { shape: { race_distance: plan.race_distance, weeks }, start };
}
