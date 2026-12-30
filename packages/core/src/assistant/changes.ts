import { errorMessage } from "../errors";
import { type Explanation, vdotFromRace } from "../paces/vdot";
import { RACE_DISTANCE_M } from "../paces/load";
import {
  checkPlanNotes,
  editableParts,
  editSession,
  type SessionChanges,
  sessionWithChanges,
  swapSessions,
} from "../plans/edit-session";
import { type GeneratedPlan, generatePlan, planShape } from "../plans/generate";
import { type PlanInput, planInputIssues } from "../plans/plan-input";
import { writeMethodNotes } from "../plans/method-notes";
import {
  applyRecalculation,
  checkFingerprints,
  planRecalculation,
  type Recalculation,
} from "../plans/recalculate";
import { checkPlan } from "../plans/rules";
import {
  defaultWeekPattern,
  patternCounts,
  weekdayOf,
  type WeekPattern,
} from "../plans/week-pattern";
import { PlanExistsError, writeGeneratedPlan } from "../plans/write-plan";
import { isIsoDate } from "../tracking/dates";
import type { Entry } from "../tracking/links";
import { planPaths } from "../tracking/plan-links";
import { METRES_PER_KM } from "../units/units";
import type { PlanNote, SessionNote } from "../vault/schema";
import type { WorkoutItem } from "../workouts/workout";
import {
  type AppliedChange,
  type AssistantContext,
  AssistantError,
  type RecentRace,
  sharedState,
} from "./context";
import { km, paceRange, type ShareFilter } from "./share";

/** Days and hard sessions suggested when the AI app gives no week, as in the New plan form. */
const SUGGESTED = { runs: 4, hard: 1 } as const;

/** One session to change, as the tool takes it. */
export interface SessionEdit {
  readonly session: string;
  readonly date?: string | undefined;
  readonly swap_with?: string | undefined;
  readonly distance_km?: number | undefined;
  /** [fastest, slowest] s/km, or null to clear it. */
  readonly pace?: readonly [number, number] | null | undefined;
  readonly time_of_day?: SessionNote["slot"] | null | undefined;
  readonly skip?: boolean | undefined;
  readonly steps?: readonly WorkoutItem[] | null | undefined;
}

interface PlannedEdit {
  readonly path: string;
  readonly before: SessionNote;
  readonly swapWith?: Entry<SessionNote>;
  readonly changes: SessionChanges;
}

/** A change that was previewed: enough to write it, and to notice that the notes moved on. */
export type PendingChange =
  | { readonly kind: "sessions"; readonly edits: readonly PlannedEdit[] }
  | { readonly kind: "plan"; readonly plan: GeneratedPlan; readonly race?: RecentRace }
  | { readonly kind: "recalculation"; readonly planId: string; readonly basis: string };

interface Preview {
  readonly change: PendingChange;
  readonly shown: Record<string, unknown>;
}

const STALE = "The plan changed since this preview. Make a new preview.";

export function findPlan(context: AssistantContext, id: string): PlanNote {
  const plan = context.index.plans().find(([, p]) => p.id === id)?.[1];
  if (!plan) throw new AssistantError("There is no plan with that id. get_overview lists them.");
  return plan;
}

const explain = (context: AssistantContext, issues: readonly Explanation[]): string =>
  issues.map((issue) => context.t(issue.key, issue.vars)).join(" ");

/** Checks a batch of edits and shows each session before and after, with new rule warnings. */
export function previewSessions(
  context: AssistantContext,
  filter: ShareFilter,
  edits: readonly SessionEdit[]
): Preview {
  const done = new Set(
    sharedState(context).entries.flatMap((e) =>
      e.kind === "session" && (e.status === "done" || e.status === "partial") ? [e.path] : []
    )
  );
  const used = new Set<string>();
  const find = (id: string): Entry<SessionNote> => {
    const path = filter.sessionPath(id);
    const note = context.index.get(path);
    if (note?.kind !== "session") {
      throw new AssistantError(`There is no session "${id}". get_plan lists them.`);
    }
    if (used.has(path)) throw new AssistantError(`"${id}" is in this change more than once.`);
    used.add(path);
    if (done.has(path)) {
      const reason = context.share.runs ? "is already done, so it stays as it is" : "cannot change";
      throw new AssistantError(`"${id}" ${reason}.`);
    }
    return [path, note];
  };

  const after = new Map<string, SessionNote>();
  const planned = edits.map((edit): PlannedEdit => {
    const [path, before] = find(edit.session);
    const swapWith = edit.swap_with === undefined ? undefined : find(edit.swap_with);
    checkLimits(edit, before, swapWith?.[1]);
    const changes = changesFor(edit, before);
    const moved = swapWith ? { ...before, date: swapWith[1].date } : before;
    if (!swapWith && Object.keys(changes).length === 0) {
      throw new AssistantError(`Nothing changes in "${edit.session}".`);
    }
    try {
      after.set(path, sessionWithChanges(moved, changes));
    } catch (error) {
      throw new AssistantError(`"${edit.session}": ${errorMessage(error)}`);
    }
    if (swapWith) after.set(swapWith[0], { ...swapWith[1], date: before.date });
    return { path, before, changes, ...(swapWith ? { swapWith } : {}) };
  });

  return {
    change: { kind: "sessions", edits: planned },
    shown: {
      changes: [...after].map(([path, session]) => {
        const before = context.index.get(path) as SessionNote;
        return {
          before: { ...filter.session(path, before, true), status: skipState(before) },
          after: { ...filter.session(path, session, true), status: skipState(session) },
        };
      }),
      new_warnings: newWarnings(context, filter, after),
    },
  };
}

const skipState = (session: SessionNote) => (session.skipped_by === "user" ? "skipped" : "planned");

function checkLimits(edit: SessionEdit, session: SessionNote, other?: SessionNote): void {
  const refuse = (reason: string): never => {
    throw new AssistantError(`"${edit.session}": ${reason}`);
  };
  const parts = editableParts(session);
  const scheduled = edit.date !== undefined || edit.skip !== undefined || other !== undefined;
  if (scheduled && !parts.schedule) refuse("the goal race cannot move, swap or be skipped.");
  if (other) {
    if (edit.date !== undefined) refuse("give a date or a swap, not both.");
    if (other.plan !== session.plan) refuse("sessions swap within one plan.");
    if (!editableParts(other).schedule) refuse("the goal race cannot swap.");
    if (other.date === session.date) refuse("both sessions are on the same day already.");
  }
  if (edit.date !== undefined && !isIsoDate(edit.date)) refuse("the date is not a real date.");
  if (!parts.running && [edit.distance_km, edit.pace, edit.steps].some((v) => v !== undefined)) {
    refuse("strength has no distance, pace or steps.");
  }
  if (edit.distance_km !== undefined) {
    const stepsAfter = edit.steps === undefined ? !parts.distance : edit.steps !== null;
    if (stepsAfter) refuse("its steps set the distance; change the steps instead.");
  }
}

/** Only what differs, so an edit that repeats the session's values leaves it unmarked. */
function changesFor(edit: SessionEdit, session: SessionNote): SessionChanges {
  const { pace, time_of_day: slot, steps, skip } = edit;
  const distance_m =
    edit.distance_km === undefined ? undefined : Math.round(edit.distance_km * METRES_PER_KM);
  const isSkipped = session.status === "skipped";
  return {
    ...(edit.date === undefined || edit.date === session.date ? {} : { date: edit.date }),
    ...(distance_m === undefined || distance_m === session.target_distance_m
      ? {}
      : { target_distance_m: distance_m }),
    ...(pace === undefined || samePace(pace, session) ? {} : { pace_s_per_km: pace }),
    ...(slot === undefined || slot === (session.slot ?? null) ? {} : { slot }),
    ...(steps === undefined ? {} : { steps }),
    ...(skip === undefined || skip === isSkipped ? {} : { status: skip ? "skipped" : "planned" }),
  };
}

function samePace(pace: readonly [number, number] | null, session: SessionNote): boolean {
  const { target_pace_min_s_per_km: fast, target_pace_max_s_per_km: slow } = session;
  return pace === null ? fast === undefined : pace[0] === fast && pace[1] === slow;
}

/** Safety-rule findings the plans would have and do not have now. */
function newWarnings(
  context: AssistantContext,
  filter: ShareFilter,
  after: ReadonlyMap<string, SessionNote>
) {
  const plans = new Set([...after.values()].map((s) => s.plan));
  return context.index
    .plans()
    .filter(([, plan]) => plans.has(plan.id))
    .flatMap(([, plan]) => {
      const sessions = context.index.sessions(plan.id);
      const id = (f: ReturnType<typeof checkPlanNotes>[number]) =>
        `${f.week_start}:${f.rule}:${f.level}`;
      const now = new Set(
        checkPlanNotes(
          plan,
          sessions.map(([, s]) => s)
        ).map(id)
      );
      return checkPlanNotes(
        plan,
        sessions.map(([path, s]) => after.get(path) ?? s)
      )
        .filter((f) => !now.has(id(f)))
        .map((f) => filter.finding(f));
    });
}

/** A new plan, as the tool takes it. */
export interface NewPlanRequest {
  readonly name: string;
  readonly race_distance: PlanInput["raceDistance"];
  readonly race_date: string;
  readonly start_date?: string | undefined;
  readonly weekly_km: number;
  readonly recent_race?: RecentRace | undefined;
  readonly week?: WeekPattern | undefined;
  readonly intensity?: string | undefined;
  readonly goal_time_s?: number | undefined;
}

export function previewPlan(
  context: AssistantContext,
  filter: ShareFilter,
  request: NewPlanRequest
): Preview {
  const { recent_race: race } = request;
  const vdot = race ? fitnessOf(race) : context.profile.vdot;
  if (vdot === undefined) {
    throw new AssistantError("Ask the runner for a recent race: its distance and time.");
  }
  if (!isIsoDate(request.race_date)) throw new AssistantError("The race date is not a real date.");
  const week =
    request.week ??
    defaultWeekPattern(weekdayOf(request.race_date), SUGGESTED.runs, SUGGESTED.hard);
  const input: PlanInput = {
    name: request.name.trim(),
    raceDistance: request.race_distance,
    raceDate: request.race_date,
    startDate: request.start_date ?? context.today,
    vdot,
    weeklyVolume_m: request.weekly_km * METRES_PER_KM,
    ...patternCounts(week),
    week,
    intensity: request.intensity ?? context.defaultIntensity,
    ...(request.goal_time_s === undefined ? {} : { goalTime_s: request.goal_time_s }),
  };
  const issues = planInputIssues(input);
  if (issues.length > 0) throw new AssistantError(explain(context, issues));
  const plan = generatePlan(input);
  if (context.index.plans().some(([, p]) => p.id === plan.id)) {
    throw new AssistantError(context.t("plan-new.exists"));
  }
  return {
    change: { kind: "plan", plan, ...(race ? { race } : {}) },
    shown: {
      ...planOutline(context, plan),
      warnings: checkPlan(planShape(plan)).map((f) => filter.finding(f)),
    },
  };
}

function fitnessOf(race: RecentRace): number {
  try {
    return vdotFromRace(RACE_DISTANCE_M[race.distance], race.time_s).value;
  } catch {
    throw new AssistantError("The recent race's time does not fit its distance.");
  }
}

function planOutline(context: AssistantContext, plan: GeneratedPlan) {
  return {
    name: plan.input.name,
    race_date: plan.input.raceDate,
    start_date: plan.startDate,
    week: plan.week,
    weeks: plan.weeks.map((week) => ({
      phase: week.phase,
      planned_km: km(week.distance_m),
      sessions: week.sessions.map((s) => ({
        date: s.date,
        type: s.type,
        title: context.t(s.title.key, s.title.vars),
        ...(s.duration_s === undefined
          ? { distance_km: km(s.distance_m), pace: paceRange(...(s.pace_s_per_km ?? [])) }
          : { duration_s: s.duration_s }),
      })),
    })),
  };
}

interface CheckedRecalculation {
  readonly recalc: Recalculation;
  readonly checked: Awaited<ReturnType<typeof checkFingerprints>>;
  /** Everything it would write or trash, to compare with what was previewed. */
  readonly basis: string;
}

async function recalculate(
  context: AssistantContext,
  planId: string
): Promise<CheckedRecalculation> {
  const { index, profile, today } = context;
  if (profile.vdot === undefined) throw new AssistantError(context.t("recalc.no-fitness"));
  const result = planRecalculation({
    plan: findPlan(context, planId),
    sessions: index.sessions(planId),
    activities: index.activities(),
    today,
    vdot: profile.vdot,
  });
  if (!result.ok) throw new AssistantError(explain(context, result.issues));
  const checked = await checkFingerprints(context.store, result.value);
  return {
    recalc: result.value,
    checked,
    basis: JSON.stringify([
      result.value.generated,
      checked.replace,
      checked.kept.map(([path]) => path),
    ]),
  };
}

export async function previewRecalculation(
  context: AssistantContext,
  filter: ShareFilter,
  planId: string
): Promise<Preview> {
  const { recalc, checked, basis } = await recalculate(context, planId);
  return {
    change: { kind: "recalculation", planId, basis },
    shown: {
      sessions_replaced: checked.replace.map((path) => filter.sessionId(path)),
      sessions_kept: checked.kept.map(([path]) => filter.sessionId(path)),
      new_plan: planOutline(context, recalc.generated),
    },
  };
}

/** Writes a previewed change, unless the notes it was made from have changed. */
export async function applyChange(
  context: AssistantContext,
  change: PendingChange
): Promise<AppliedChange> {
  switch (change.kind) {
    case "sessions":
      return applySessions(context, change.edits);
    case "plan":
      return applyPlan(context, change.plan, change.race);
    case "recalculation": {
      const { recalc, checked, basis } = await recalculate(context, change.planId);
      if (basis !== change.basis) throw new AssistantError(STALE);
      const { store, layout, index, t, dailyNote } = context;
      const planPath = planPaths(index.plans()).get(change.planId);
      const done = await applyRecalculation(store, layout, recalc, checked, planPath, t, dailyNote);
      return { kind: "recalculation", ...done };
    }
  }
}

async function applySessions(
  { store, layout, index }: AssistantContext,
  edits: readonly PlannedEdit[]
): Promise<AppliedChange> {
  const same = (path: string, note: SessionNote) =>
    JSON.stringify(index.get(path)) === JSON.stringify(note);
  const fresh = edits.every(
    ({ path, before, swapWith }) => same(path, before) && (!swapWith || same(...swapWith))
  );
  if (!fresh) throw new AssistantError(STALE);
  let count = 0;
  for (const { path, before, swapWith, changes } of edits) {
    let current = path;
    if (swapWith) {
      [current] = await swapSessions(store, layout, [path, before], swapWith);
      count++;
    }
    if (Object.keys(changes).length > 0) await editSession(store, layout, current, changes);
    count++;
  }
  return { kind: "sessions", count };
}

async function applyPlan(
  { store, layout, index, t, dailyNote }: AssistantContext,
  plan: GeneratedPlan,
  race: RecentRace | undefined
): Promise<AppliedChange> {
  try {
    const { created } = await writeGeneratedPlan(store, layout, index, plan, t, dailyNote);
    await writeMethodNotes(store, layout, t);
    return { kind: "plan", sessions: created, ...(race ? { race } : {}) };
  } catch (error) {
    if (error instanceof PlanExistsError) throw new AssistantError(t("plan-new.exists"));
    throw error;
  }
}
