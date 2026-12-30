import { percent } from "../numbers";
import { type ProfileRace, type RacePrediction, racePrediction } from "../paces/prediction";
import { isRun, type PlanNote } from "../vault/schema";
import { ALERTS } from "./alerts";
import { type CalendarEntry, isSession, type SessionEntry } from "./calendar";
import { addDays, DAYS_PER_WEEK, daysBetween, weekStart } from "./dates";
import { type FitnessTrend, fitnessTrend } from "./fitness-trend";
import { intensitySplit } from "./intensity";
import type { TrainingState } from "./training-state";
import { averageDistance, type WeekBar, weekBars } from "./week-bars";

const OVERVIEW_WEEKS = 12;
const RECENT_WEEKS = 4;

export interface Overview {
  /** The plan of the next race. */
  readonly plan?: {
    readonly path: string;
    readonly note: PlanNote;
    /** Negative in the days after the race. */
    readonly daysToRace: number;
    readonly prediction?: RacePrediction;
  };
  readonly next?: SessionEntry;
  /** Up to twelve weeks, this one last, from the first week with a run or a session. */
  readonly weeks: readonly WeekBar[];
  readonly average?: { readonly weeks: number; readonly distance_m: number };
  readonly fitness: FitnessTrend;
  /** Longest run of the last 30 days, and how far the next can go within the spike rule. */
  readonly longest?: {
    readonly distance_m: number;
    readonly date: string;
    readonly upTo_m: number;
  };
  /** Share of easy running in the last four weeks. */
  readonly easyPercent?: number;
}

/** What the runner's training looks like today, with or without a plan. */
export function overview(state: TrainingState, race: ProfileRace | undefined): Overview {
  const { today, entries, week } = state;
  const runs = state.runs.filter((r) => isRun(r) && r.date <= today);
  const active = new Set(state.calendarPlans.filter((p) => p.active).map((p) => p.id));
  const next = nextSession(entries, active, today);
  const weeks = recentWeeks(state);
  const average = averageDistance(weeks, RECENT_WEEKS);
  const longest = longestRun(runs, today);
  const from = addDays(today, 1 - RECENT_WEEKS * DAYS_PER_WEEK);
  const recent = entries.filter((e) => e.date >= from && e.date <= today);
  const easy = intensitySplit(
    recent.filter(isSession),
    recent.filter((e) => !isSession(e))
  ).done;
  const daysToRace = week && daysBetween(today, week.plan.race_date);
  const prediction =
    week && daysToRace !== undefined && daysToRace >= 0
      ? racePrediction(race, week.plan.race_distance)
      : undefined;
  return {
    ...(week && daysToRace !== undefined
      ? {
          plan: {
            path: week.planPath,
            note: week.plan,
            daysToRace,
            ...(prediction ? { prediction } : {}),
          },
        }
      : {}),
    ...(next ? { next } : {}),
    weeks,
    ...(average ? { average } : {}),
    fitness: fitnessTrend(state.runs, today),
    ...(longest ? { longest } : {}),
    ...(easy === undefined ? {} : { easyPercent: percent(easy) }),
  };
}

/** The first session of these plans still to do, from today on. `entries` come by date. */
export function nextSession(
  entries: readonly CalendarEntry[],
  planIds: ReadonlySet<string>,
  today: string
): SessionEntry | undefined {
  return entries
    .filter(isSession)
    .find((e) => e.date >= today && e.status === "planned" && planIds.has(e.session.plan));
}

function recentWeeks({ entries, runs, today }: TrainingState): WeekBar[] {
  const from = addDays(weekStart(today), -(OVERVIEW_WEEKS - 1) * DAYS_PER_WEEK);
  const bars = weekBars(
    entries.filter(isSession).map((e) => e.session),
    runs,
    from,
    today,
    today
  );
  const first = bars.findIndex((b) => b.done_m > 0 || b.planned_m + b.race_m > 0);
  return first === -1 ? [] : bars.slice(first);
}

function longestRun(runs: TrainingState["runs"], today: string): Overview["longest"] {
  const from = addDays(today, -ALERTS.spikeWindowDays);
  const [longest] = runs
    .filter((r) => r.date >= from && r.distance_m > 0)
    .sort((a, b) => b.distance_m - a.distance_m);
  if (longest === undefined) return undefined;
  const { distance_m, date } = longest;
  return { distance_m, date, upTo_m: distance_m * (1 + ALERTS.spikeLow) };
}
