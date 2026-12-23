import { type ActivityNote, isRun } from "../vault/schema";

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;

export type RunTotal = Pick<ActivityNote, "distance_m" | "duration_s">;

/** What was done for a session: its main run and any others, such as a warm-up. */
export interface SessionRuns {
  readonly activity?: ActivityNote;
  readonly extras?: readonly ActivityNote[];
}

/**
 * Distance and time over every run of a session; undefined before it has a main run. A strength
 * workout linked to a run by hand adds nothing, and the reverse.
 */
export function doneTotal({ activity, extras = [] }: SessionRuns): RunTotal | undefined {
  if (activity === undefined) return undefined;
  return extras
    .filter((extra) => isRun(extra) === isRun(activity))
    .reduce<RunTotal>(
      (total, extra) => ({
        distance_m: total.distance_m + extra.distance_m,
        duration_s: total.duration_s + extra.duration_s,
      }),
      { distance_m: activity.distance_m, duration_s: activity.duration_s }
    );
}

/**
 * Minutes from the end of the earlier run to the start of the later one, 0 when they overlap,
 * Infinity when either has no start. Ends use moving time, so pauses make the gap look longer.
 */
export function minutesBetween(a: ActivityNote, b: ActivityNote): number {
  if (a.start === undefined || b.start === undefined) return Infinity;
  const [aStart, bStart] = [Date.parse(a.start), Date.parse(b.start)];
  const earlierEnd =
    aStart <= bStart
      ? aStart + a.duration_s * MS_PER_SECOND
      : bStart + b.duration_s * MS_PER_SECOND;
  return Math.max(0, Math.max(aStart, bStart) - earlierEnd) / MS_PER_MINUTE;
}
