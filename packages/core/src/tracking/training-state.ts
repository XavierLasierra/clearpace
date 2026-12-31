import { trainingPaces } from "../paces/vdot";
import type { RunnerProfile } from "../paces/load";
import { checkPlanNotes } from "../plans/edit-session";
import type { RuleFinding } from "../plans/rules";
import type { NoteIndex, Skipped } from "../vault/note-index";
import type { ActivityNote } from "../vault/schema";
import { type ExportReminder, exportReminder } from "../workouts/export-reminder";
import type { ExportRecord } from "../workouts/export-workouts";
import { ALERT_LEVELS, type AlertLevel, weekAlert, type WeekAlert } from "./alerts";
import { type CalendarEntry, calendarEntries, type CalendarPlan, calendarPlans } from "./calendar";
import { type CurrentWeek, currentWeek } from "./current-week";
import { addDays, DAYS_PER_WEEK, weekStart } from "./dates";
import type { IntensityLimits } from "./intensity";
import { activePlanIds, matchActivities, type MatchInput, type MatchResult } from "./match";

export type PlanFinding = RuleFinding & { readonly week_start: string; readonly plan: string };

export type ShownAlert = WeekAlert & { readonly level: AlertLevel; readonly id: string };

/** What the runner's notes add up to today, for the views and the AI tools. */
export interface TrainingState {
  readonly plans: number;
  readonly sessions: number;
  readonly activities: number;
  readonly problems: readonly Skipped[];
  /** This week of the next race's plan; undefined when no plan is active. */
  readonly week: CurrentWeek | undefined;
  /** Safety-rule findings of every active plan's notes as they stand. */
  readonly findings: readonly PlanFinding[];
  /** Every plan, oldest race first; `color` picks its stripe in the views. */
  readonly calendarPlans: readonly CalendarPlan[];
  /** Every session and every unclaimed run, by date, for the list and month views. */
  readonly entries: readonly CalendarEntry[];
  /** Every run, so week totals count runs the filters hide. */
  readonly runs: readonly ActivityNote[];
  readonly today: string;
  /** Last week's and this week's alerts that fired and were not kept, newest first. */
  readonly alerts: readonly ShownAlert[];
  /** Set when the workouts exported for the watch are out of date. */
  readonly exportReminder: ExportReminder | undefined;
}

export interface TrainingContext {
  readonly profile: RunnerProfile;
  readonly hrThresholdBpm?: number;
  /** Ids of alerts the user chose to keep the plan for. */
  readonly kept: readonly string[];
  /** The last export for the watch, when there is one to remind about. */
  readonly exported?: ExportRecord;
}

/** Reads the state from the index; matching here only reads, so it may be ahead of the notes. */
export function trainingState(
  index: NoteIndex,
  today: string,
  context: TrainingContext
): TrainingState {
  const plans = index.plans();
  const planNotes = plans.map(([, plan]) => plan);
  const input: MatchInput = {
    sessions: index.sessions(),
    activities: index.activities(),
    planIds: activePlanIds(planNotes, today),
    today,
  };
  const match = matchActivities(input);
  const limits = limitsOf(context);
  const week = currentWeek(plans, input, match, limits);
  return {
    plans: plans.length,
    sessions: input.sessions.length,
    activities: input.activities.length,
    problems: index.problems(),
    week,
    alerts: week ? shownAlerts(week.plan.id, input, match, limits, context.kept) : [],
    findings: plans
      .filter(([, plan]) => input.planIds.has(plan.id))
      .flatMap(([, plan]) =>
        checkPlanNotes(
          plan,
          input.sessions.map(([, s]) => s)
        ).map((finding) => ({ ...finding, plan: plan.id }))
      ),
    calendarPlans: calendarPlans(plans, input.planIds),
    entries: calendarEntries(input, match, limits),
    runs: input.activities.map(([, a]) => a),
    today,
    exportReminder:
      context.exported && exportReminder(context.exported, planNotes, input.sessions, today),
  };
}

/** What counts as easy and hard for this runner. */
function limitsOf({ profile, hrThresholdBpm }: TrainingContext): IntensityLimits {
  return {
    ...(profile.vdot === undefined ? {} : { paces: trainingPaces(profile.vdot).value }),
    ...(hrThresholdBpm ? { hrThresholdBpm } : {}),
  };
}

function shownAlerts(
  planId: string,
  input: MatchInput,
  match: MatchResult,
  limits: IntensityLimits,
  kept: readonly string[]
): ShownAlert[] {
  const { today, activities } = input;
  const planMatch = {
    ...match,
    sessions: match.sessions.filter((m) => m.session.plan === planId),
  };
  const rank = (level: string) => ALERT_LEVELS.indexOf(level as AlertLevel);
  const thisWeek = weekStart(today);
  return [thisWeek, addDays(thisWeek, -DAYS_PER_WEEK)].flatMap((start): ShownAlert[] => {
    const alert = weekAlert({ match: planMatch, activities, ...limits, today }, start);
    if (alert.level === undefined) return [];
    // Kept up to some level: hidden until the week's alert rises above that level.
    const prefix = `${planId}:${start}:`;
    const keptLevel = Math.max(
      -1,
      ...kept.filter((id) => id.startsWith(prefix)).map((id) => rank(id.slice(prefix.length)))
    );
    if (rank(alert.level) <= keptLevel) return [];
    return [{ ...alert, level: alert.level, id: `${prefix}${alert.level}` }];
  });
}
