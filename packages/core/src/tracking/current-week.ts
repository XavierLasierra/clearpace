import type { PlanNote, SessionNote, ActivityNote } from "../vault/schema";
import { addDays, DAYS_PER_WEEK, weekStart } from "./dates";
import { harderThanPlanned, type IntensityLimits } from "./intensity";
import type { Entry } from "./links";
import type { MatchInput, MatchResult } from "./match";
import { emptyWeek, weeklyVolume, type WeekVolume } from "./weekly";

export interface WeekSession {
  readonly path: string;
  readonly session: SessionNote;
  /** Status from matching, which may be ahead of the note until it is written. */
  readonly status: SessionNote["status"];
  /** The session's main run. */
  readonly activity?: ActivityNote;
  /** Its other runs, such as a warm-up; see doneTotal for the sum. */
  readonly extras?: readonly ActivityNote[];
  /** True when an easy session was run too hard. */
  readonly harder?: boolean;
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
  result: MatchResult,
  limits: IntensityLimits = {}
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
        ...(activity ? { activity, harder: harderThanPlanned(m.session, activity, limits) } : {}),
        extras: m.extras.flatMap((path) => activities.get(path) ?? []),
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
  };
}
