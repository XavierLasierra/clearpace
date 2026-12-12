import type { PlanNote, SessionNote, WorkoutNote } from "../vault/schema";
import { addDays } from "./dates";
import type { Entry, MatchInput, MatchResult } from "./match";
import { weeklyVolume, weekStart, type WeekVolume } from "./weekly";

const DAYS_PER_WEEK = 7;

export interface WeekSession {
  readonly path: string;
  readonly session: SessionNote;
  /** Status from matching, which may be ahead of the note until it is written. */
  readonly status: SessionNote["status"];
  readonly workout?: WorkoutNote;
}

export interface CurrentWeek {
  readonly planPath: string;
  readonly plan: PlanNote;
  readonly week: WeekVolume;
  readonly sessions: readonly WeekSession[];
  /** Runs this week that no session claims. */
  readonly unplanned: number;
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
  const workouts = new Map(input.workouts);

  const sessions = result.sessions
    .filter((m) => m.session.plan === plan.id && inWeek(m.session.date))
    .map((m): WeekSession => {
      const workout = m.workout === undefined ? undefined : workouts.get(m.workout);
      return {
        path: m.path,
        session: m.session,
        status: m.status,
        ...(workout ? { workout } : {}),
      };
    });
  const weekWorkouts = input.workouts.filter(([, w]) => inWeek(w.date));
  const unplanned = new Set(result.unplanned);
  const [week] = weeklyVolume(
    sessions.map((s) => ({ ...s.session, status: s.status })),
    weekWorkouts.map(([, w]) => w)
  );
  return {
    planPath,
    plan,
    week: week ?? emptyWeek(start),
    sessions,
    unplanned: weekWorkouts.filter(([path]) => unplanned.has(path)).length,
  };
}

function emptyWeek(start: string): WeekVolume {
  return {
    week_start: start,
    planned_distance_m: 0,
    planned_duration_s: 0,
    actual_distance_m: 0,
    actual_duration_s: 0,
    sessions: { planned: 0, done: 0, partial: 0, skipped: 0 },
    workouts: 0,
  };
}
