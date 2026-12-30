import type { Translate } from "../i18n/translator";
import type { Explanation } from "../paces/vdot";
import { addDays, DAYS_PER_WEEK, daysBetween, weekStart } from "../tracking/dates";
import { METRES_PER_KM } from "../units/units";
import type { VaultLayout } from "../vault/paths";
import {
  type ActivityNote,
  isRun,
  isStrength,
  type PlanNote,
  type SessionNote,
} from "../vault/schema";
import type { Store } from "../vault/store";
import { type GeneratedPlan, generatePlan } from "./generate";
import { builtInMethods, HARD_SESSION_TYPES, type MethodRegistry } from "./methods";
import { sessionFingerprint, writeSessions } from "./write-plan";
import type { WeekPattern } from "./week-pattern";
import type { Entry } from "../tracking/links";
import { type PlanInput, maxWeeklyVolume_m, planInputIssues, GENERATOR } from "./plan-input";

/** Weeks of actual running averaged to set the new starting volume. */
const RECENT_WEEKS = 2;
const ROUND_TO_M = 100;

export interface RecalcInput {
  readonly plan: PlanNote;
  /** The plan's sessions. */
  readonly sessions: readonly Entry<SessionNote>[];
  /** Every activity, for the recent weekly distance. */
  readonly activities: readonly Entry<ActivityNote>[];
  /** Local date: the new plan starts after it. */
  readonly today: string;
  /** Current fitness score, from the runner profile. */
  readonly vdot: number;
}

export interface Recalculation {
  /** The remaining weeks, under the old plan's id. */
  readonly generated: GeneratedPlan;
  /** Sessions from the new plan's start that a recalculation may replace, if unchanged. */
  readonly candidates: readonly Entry<SessionNote>[];
  /** Sessions from the new plan's start that stay: run, skipped, linked or edited by the user. */
  readonly kept: readonly Entry<SessionNote>[];
}

export type RecalcResult =
  | { readonly ok: true; readonly value: Recalculation }
  | { readonly ok: false; readonly issues: readonly Explanation[] };

/**
 * A new plan for the weeks left before the race, with the same methods and week as the old one:
 * the stored weekdays, else the most running, hard and strength sessions of any week. It starts
 * from the current fitness score and the lower of the recent weekly distance and this week's
 * planned distance, so missed weeks restart lower.
 */
export function planRecalculation(
  input: RecalcInput,
  registry: MethodRegistry = builtInMethods()
): RecalcResult {
  const { plan, sessions, today } = input;
  if (plan.authored !== "generated") {
    return { ok: false, issues: [{ key: "recalc.not-generated", vars: {} }] };
  }
  const ids = plan.method.split(",").map((id) => id.trim());
  const pick = (kind: "structure" | "intensity" | "pace") =>
    ids.find((id) => registry.get(kind, id) !== undefined);
  const intensity = pick("intensity");
  const structure = pick("structure");
  const pace = pick("pace");
  if (!intensity || !structure || !pace) {
    return { ok: false, issues: [{ key: "plan.input.method", vars: {} }] };
  }

  const shape = weekShape(sessions.map(([, s]) => s));
  const wanted: PlanInput = {
    name: plan.name,
    raceDistance: plan.race_distance,
    raceDate: plan.race_date,
    startDate: addDays(today, 1),
    vdot: input.vdot,
    weeklyVolume_m: startVolume(input),
    runningDays: shape.runningDays,
    hardPerWeek: shape.hardPerWeek,
    strengthPerWeek: shape.strengthPerWeek,
    ...weekFrom(plan),
    intensity,
    structure,
    pace,
    ...(plan.goal_time_s === undefined ? {} : { goalTime_s: plan.goal_time_s }),
    fullWeeks: planWeeks(plan, sessions),
  };
  const planInput = {
    ...wanted,
    weeklyVolume_m: Math.min(wanted.weeklyVolume_m, maxWeeklyVolume_m(wanted, registry)),
  };
  const issues = planInputIssues(planInput, registry);
  if (issues.length > 0) return { ok: false, issues: issues.map((i) => explain(i, planInput)) };

  const generated = { ...generatePlan(planInput, registry), id: plan.id };
  const later = sessions.filter(([, s]) => s.date >= generated.startDate);
  return {
    ok: true,
    value: {
      generated,
      candidates: later.filter(([, s]) => replaceable(s)),
      kept: later.filter(([, s]) => !replaceable(s)),
    },
  };
}

/**
 * Splits the candidates by fingerprint: a session whose fields or body changed since it was
 * written was edited by hand and stays.
 */
export async function checkFingerprints(
  store: Store,
  recalc: Recalculation
): Promise<{ replace: string[]; kept: Entry<SessionNote>[] }> {
  const replace: string[] = [];
  const kept = [...recalc.kept];
  for (const entry of recalc.candidates) {
    const [path, session] = entry;
    const body = await store.readBody(path);
    if (body !== null && sessionFingerprint(session, body) === session.fingerprint) {
      replace.push(path);
    } else {
      kept.push(entry);
    }
  }
  return { replace, kept };
}

/**
 * Moves the replaced sessions to the trash and writes the new ones. A day with a kept run gets no
 * new run, and a day with kept strength no new strength.
 *
 * SHORTCUT(clearpace): the plan note's week overview is left as first generated — ceiling: it
 * shows the old weekly distances after a recalculation; upgrade: when the Store can rewrite a
 * note body, or the overview moves into the training view.
 */
export async function applyRecalculation(
  store: Store,
  layout: VaultLayout,
  recalc: Recalculation,
  checked: { readonly replace: readonly string[]; readonly kept: readonly Entry<SessionNote>[] },
  planPath: string | undefined,
  t: Translate,
  dailyNote?: (date: string) => string | undefined
): Promise<{ removed: number; created: number }> {
  for (const path of checked.replace) await store.trash(path);
  const keptRuns = new Set(checked.kept.filter(([, s]) => !isStrength(s)).map(([, s]) => s.date));
  const keptStrength = new Set(
    checked.kept.filter(([, s]) => isStrength(s)).map(([, s]) => s.date)
  );
  const { generated } = recalc;
  const created = await writeSessions(
    store,
    layout,
    generated,
    planPath,
    generated.weeks,
    t,
    dailyNote,
    (s) => (isStrength(s) ? keptStrength : keptRuns).has(s.date)
  );
  return { removed: checked.replace.length, created };
}

/** Whole weeks from the plan's first session to its race. */
function planWeeks(plan: PlanNote, sessions: readonly Entry<SessionNote>[]): number {
  const first = sessions.map(([, s]) => s.date).reduce((a, b) => (a < b ? a : b), plan.race_date);
  return Math.ceil((daysBetween(first, plan.race_date) + 1) / DAYS_PER_WEEK);
}

/** The New plan form's messages speak of its fields, which a recalculation does not have. */
function explain(issue: Explanation, input: PlanInput): Explanation {
  if (issue.key === "plan.input.weeks-short") return { key: "recalc.taper", vars: {} };
  if (issue.key === "plan.input.volume" || issue.key === "plan.input.volume-per-run") {
    const km = Math.round(input.weeklyVolume_m / METRES_PER_KM);
    return { key: "recalc.volume", vars: { km, min: issue.vars.min ?? 0 } };
  }
  return issue;
}

/** Generated, still planned, never run, linked or skipped, and written with a fingerprint. */
function replaceable(session: SessionNote): boolean {
  return (
    session.authored === "generated" &&
    session.status === "planned" &&
    session.activity === undefined &&
    session.skipped_by === undefined &&
    session.fingerprint !== undefined
  );
}

/** The week the plan was made with, for plans that stored it. */
function weekFrom(plan: PlanNote): { week?: WeekPattern } {
  if (plan.run_days === undefined || plan.long_day === undefined) return {};
  return {
    week: {
      run: plan.run_days,
      long: plan.long_day,
      hard: plan.hard_days ?? [],
      strength: plan.strength_days ?? [],
    },
  };
}

/** Most running days and hard sessions in any week of the plan, within the generator's limits. */
function weekShape(sessions: readonly SessionNote[]): {
  runningDays: number;
  hardPerWeek: number;
  strengthPerWeek: number;
} {
  const weeks = new Map<string, { days: Set<string>; hard: number; strength: number }>();
  for (const s of sessions) {
    if (s.type === "race") continue;
    const key = weekStart(s.date);
    const week = weeks.get(key) ?? { days: new Set<string>(), hard: 0, strength: 0 };
    weeks.set(key, week);
    if (isStrength(s)) {
      week.strength++;
      continue;
    }
    week.days.add(s.date);
    if (HARD_SESSION_TYPES.has(s.type)) week.hard++;
  }
  const all = [...weeks.values()];
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  return {
    runningDays: clamp(
      Math.max(0, ...all.map((w) => w.days.size)),
      GENERATOR.minRunningDays,
      GENERATOR.maxRunningDays
    ),
    hardPerWeek: clamp(Math.max(0, ...all.map((w) => w.hard)), 0, GENERATOR.maxHardPerWeek),
    strengthPerWeek: clamp(
      Math.max(0, ...all.map((w) => w.strength)),
      0,
      GENERATOR.maxStrengthPerWeek
    ),
  };
}

/** Mean of the last two full weeks run, capped at this week's plan; the plan alone if no runs. */
function startVolume({ sessions, activities, today }: RecalcInput): number {
  const thisWeek = weekStart(today);
  const from = addDays(thisWeek, -RECENT_WEEKS * DAYS_PER_WEEK);
  const nextWeek = addDays(thisWeek, DAYS_PER_WEEK);
  const run = activities
    .filter(([, w]) => isRun(w) && w.date >= from && w.date < thisWeek)
    .reduce((total, [, w]) => total + w.distance_m, 0);
  const planned = sessions
    .filter(([, s]) => s.date >= thisWeek && s.date < nextWeek && s.type !== "race")
    .reduce((total, [, s]) => total + (s.target_distance_m ?? 0), 0);
  const recent = run / RECENT_WEEKS;
  const volume = recent > 0 && planned > 0 ? Math.min(recent, planned) : recent || planned;
  return Math.round(volume / ROUND_TO_M) * ROUND_TO_M;
}
