import { type ActivityNote, isRun, isStrength, type SessionNote } from "../vault/schema";
import { addDays, DAYS_PER_WEEK, weekStart } from "./dates";

export interface SessionCounts {
  readonly planned: number;
  readonly done: number;
  readonly partial: number;
  readonly skipped: number;
}

export interface WeekVolume {
  /** Monday of the ISO week, YYYY-MM-DD. */
  readonly week_start: string;
  /** Sum of target_distance_m of the week's sessions that have one. */
  readonly planned_distance_m: number;
  /** Sum of target_duration_s of the week's sessions that have one. */
  readonly planned_duration_s: number;
  /** Sum of distance_m of every activity in the week, matched or not. */
  readonly actual_distance_m: number;
  readonly actual_duration_s: number;
  /** Sessions of the week counted by their status field. */
  readonly sessions: SessionCounts;
  readonly activities: number;
}

interface MutableSessionCounts {
  planned: number;
  done: number;
  partial: number;
  skipped: number;
}

interface MutableWeekVolume {
  readonly week_start: string;
  planned_distance_m: number;
  planned_duration_s: number;
  actual_distance_m: number;
  actual_duration_s: number;
  readonly sessions: MutableSessionCounts;
  activities: number;
}

export function emptyWeek(weekStartDate: string): MutableWeekVolume {
  return {
    week_start: weekStartDate,
    planned_distance_m: 0,
    planned_duration_s: 0,
    actual_distance_m: 0,
    actual_duration_s: 0,
    sessions: { planned: 0, done: 0, partial: 0, skipped: 0 },
    activities: 0,
  };
}

/**
 * Weekly totals from the earliest to the latest week that has a session or an activity,
 * ascending, with no gaps: weeks without notes appear with zeros. Empty input gives [].
 */
export function weeklyVolume(
  sessions: readonly SessionNote[],
  activities: readonly ActivityNote[]
): WeekVolume[] {
  if (sessions.length === 0 && activities.length === 0) return [];

  const weeks = new Map<string, MutableWeekVolume>();
  let minWeek: string | undefined;
  let maxWeek: string | undefined;

  const getBucket = (date: string): MutableWeekVolume => {
    const start = weekStart(date);
    if (minWeek === undefined || start < minWeek) minWeek = start;
    if (maxWeek === undefined || start > maxWeek) maxWeek = start;
    let bucket = weeks.get(start);
    if (!bucket) {
      bucket = emptyWeek(start);
      weeks.set(start, bucket);
    }
    return bucket;
  };

  for (const session of sessions) {
    const bucket = getBucket(session.date);
    if (session.target_distance_m !== undefined) {
      bucket.planned_distance_m += session.target_distance_m;
    }
    if (session.target_duration_s !== undefined && !isStrength(session)) {
      bucket.planned_duration_s += session.target_duration_s;
    }
    bucket.sessions[session.status] += 1;
  }

  for (const activity of activities.filter(isRun)) {
    const bucket = getBucket(activity.date);
    bucket.actual_distance_m += activity.distance_m;
    bucket.actual_duration_s += activity.duration_s;
    bucket.activities += 1;
  }

  if (minWeek === undefined || maxWeek === undefined) return [];

  const result: WeekVolume[] = [];
  for (let start = minWeek; start <= maxWeek; start = addDays(start, DAYS_PER_WEEK)) {
    result.push(weeks.get(start) ?? emptyWeek(start));
  }
  return result;
}
