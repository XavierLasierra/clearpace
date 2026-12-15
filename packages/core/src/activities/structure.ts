import type { LapSummary } from "./activity";

/** Work laps must be at least this much faster than the fastest of the other laps. */
export const WORK_LAP_SPEED_RATIO = 1.1;
/** Separate bursts of work laps needed to call a run an interval session. */
export const MIN_WORK_BOUTS = 3;
/**
 * Above this share of fast laps, the slow ones are stops in a steady run (a traffic light,
 * a drink), not recoveries.
 */
export const MAX_WORK_SHARE = 0.7;

/**
 * "intervals" when the laps show at least three separate bursts of faster running, such as
 * 6 × 800 m with jogs or rests between. Laps split into fast and slow at the largest speed
 * gap. Auto-laps of a steady run have no such gap, and one block of tempo laps between a
 * warm-up and a cool-down is a single burst, so neither counts.
 */
export function lapStructure(laps: readonly LapSummary[]): "intervals" | undefined {
  const speeds = laps.filter((lap) => lap.duration_s > 0).map((l) => l.distance_m / l.duration_s);
  if (speeds.length < MIN_WORK_BOUTS * 2 - 1) return undefined;
  const threshold = workThreshold(speeds);
  if (threshold === undefined) return undefined;

  let bouts = 0;
  let work = 0;
  let inBout = false;
  for (const speed of speeds) {
    const isWork = speed >= threshold;
    if (isWork) work++;
    if (isWork && !inBout) bouts++;
    inBout = isWork;
  }
  return bouts >= MIN_WORK_BOUTS && work / speeds.length <= MAX_WORK_SHARE
    ? "intervals"
    : undefined;
}

/**
 * Which laps are the faster work laps, split at the largest speed gap as `lapStructure` does;
 * undefined when the laps have no clear gap (a steady run, or auto-laps of a tempo run).
 */
export function workLaps(laps: readonly LapSummary[]): boolean[] | undefined {
  const speeds = laps.map((lap) => (lap.duration_s > 0 ? lap.distance_m / lap.duration_s : 0));
  const threshold = workThreshold(speeds.filter((speed) => speed > 0));
  return threshold === undefined ? undefined : speeds.map((speed) => speed >= threshold);
}

/** The slowest work-lap speed: above the largest relative gap, if that gap is big enough. */
function workThreshold(speeds: readonly number[]): number | undefined {
  const sorted = [...speeds].sort((a, b) => a - b);
  let best: { ratio: number; speed: number } | undefined;
  for (let i = 1; i < sorted.length; i++) {
    const lower = sorted[i - 1] ?? 0;
    const upper = sorted[i] ?? 0;
    const ratio = lower > 0 ? upper / lower : upper > 0 ? Infinity : 1;
    if (!best || ratio > best.ratio) best = { ratio, speed: upper };
  }
  return best && best.ratio >= WORK_LAP_SPEED_RATIO ? best.speed : undefined;
}
