import type { PlanNote, SessionNote, ActivityNote } from "../vault/schema";
import { addDays } from "./dates";
import type { Entry, MatchInput, MatchResult } from "./match";
import { weeklyVolume, weekStart, type WeekVolume } from "./weekly";

const DAYS_PER_WEEK = 7;

export interface WeekSession {
  readonly path: string;
  readonly session: SessionNote;
  /** Status from matching, which may be ahead of the note until it is written. */
  readonly status: SessionNote["status"];
  readonly activity?: ActivityNote;
}

export interface CurrentWeek {
  readonly planPath: string;
  readonly plan: PlanNote;
  readonly week: WeekVolume;
  readonly sessions: readonly WeekSession[];
  /** Runs this week that no session claims. */
  readonly unplanned: number;
  /** Every week of the plan, from its first session's week to its last, with planned against done. */
  readonly weeks: readonly PlanWeekView[];
}

export interface PlanWeekView {
  readonly volume: WeekVolume;
  readonly sessions: readonly WeekSession[];
}

/**
 * This week of the plan whose race comes next, with planned against
 * done. Undefined when no active plan has sessions.
 */
export function currentWeek(
  plans: readonly Entry<PlanNote>[],
  input: MatchInput,
  result: MatchResult
): CurrentWeek | undefined {
  // The next race first; a race of the last few days only when none is ahead.
  const active = plans
    .filter(([, plan]) => input.planIds.has(plan.id))
    .sort(([, a], [, b]) => {
      const aAhead = a.race_date >= input.today;
      const bAhead = b.race_date >= input.today;
      if (aAhead !== bAhead) return aAhead ? -1 : 1;
      return aAhead
        ? a.race_date.localeCompare(b.race_date)
        : b.race_date.localeCompare(a.race_date);
    });
  const [planPath, plan] =
    active.find(([, p]) => result.sessions.some((m) => m.session.plan === p.id)) ?? [];
  if (planPath === undefined || plan === undefined) return undefined;

  const start = weekStart(input.today);
  const end = addDays(start, DAYS_PER_WEEK);
  const inWeek = (date: string) => date >= start && date < end;
  const activities = new Map(input.activities);

  const planSessions = result.sessions
    .filter((m) => m.session.plan === plan.id)
    .map((m): WeekSession => {
      const activity = m.activity === undefined ? undefined : activities.get(m.activity);
      return {
        path: m.path,
        session: m.session,
        status: m.status,
        ...(activity ? { activity } : {}),
      };
    })
    .sort((a, b) => a.session.date.localeCompare(b.session.date));
  const sessions = planSessions.filter((s) => inWeek(s.session.date));
  const weekActivities = input.activities.filter(([, w]) => inWeek(w.date));
  const unplanned = new Set(result.unclaimed);
  const [week] = weeklyVolume(
    sessions.map((s) => ({ ...s.session, status: s.status })),
    weekActivities.map(([, w]) => w)
  );
  return {
    planPath,
    plan,
    week: week ?? emptyWeek(start),
    sessions,
    unplanned: weekActivities.filter(([path]) => unplanned.has(path)).length,
    weeks: planWeeks(
      planSessions.filter((s) => s.session.date <= plan.race_date),
      input.activities
    ),
  };
}

/** A longer span means a mistyped date; the view stops there instead of listing years. */
const MAX_PLAN_WEEKS = 60;

/**
 * Groups a plan's sessions (up to race day) into Monday weeks, gaps included, with each
 * week's volume. Actual distance counts every run in the week, planned or not.
 */
function planWeeks(
  sessions: readonly WeekSession[],
  activities: readonly Entry<ActivityNote>[]
): PlanWeekView[] {
  const first = sessions[0]?.session.date;
  const last = sessions.at(-1)?.session.date;
  if (first === undefined || last === undefined) return [];
  const from = weekStart(first);
  const to = addDays(weekStart(last), DAYS_PER_WEEK);
  const inPlan = activities.filter(([, w]) => w.date >= from && w.date < to).map(([, w]) => w);
  const volumes = new Map(
    weeklyVolume(
      sessions.map((s) => ({ ...s.session, status: s.status })),
      inPlan
    ).map((v) => [v.week_start, v])
  );
  const byWeek = new Map<string, WeekSession[]>();
  for (const s of sessions) {
    const key = weekStart(s.session.date);
    byWeek.set(key, [...(byWeek.get(key) ?? []), s]);
  }
  const weeks: PlanWeekView[] = [];
  for (
    let start = from;
    start < to && weeks.length < MAX_PLAN_WEEKS;
    start = addDays(start, DAYS_PER_WEEK)
  ) {
    weeks.push({
      volume: volumes.get(start) ?? emptyWeek(start),
      sessions: byWeek.get(start) ?? [],
    });
  }
  return weeks;
}

function emptyWeek(start: string): WeekVolume {
  return {
    week_start: start,
    planned_distance_m: 0,
    planned_duration_s: 0,
    actual_distance_m: 0,
    actual_duration_s: 0,
    sessions: { planned: 0, done: 0, partial: 0, skipped: 0 },
    activities: 0,
  };
}
