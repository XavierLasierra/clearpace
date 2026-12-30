import { mean } from "../numbers";
import { type ActivityNote, isRun } from "../vault/schema";
import { addDays, DAYS_PER_WEEK, daysBetween } from "./dates";

/** Values and sources are in docs/plan-rules.md; change both together. */
export const FITNESS_TREND = {
  /** Time constant of the average, and the history it needs before it means anything. */
  days: 42,
  /** Until here the starting value still weighs more than an eighth, so it is an early estimate. */
  settledDays: 84,
  /** With more of the recent runs than this missing a load, the line would show the gaps. */
  maxMissingShare: 0.2,
  changeDays: 28,
} as const;

export interface TrendPoint {
  readonly date: string;
  readonly value: number;
}

export type FitnessTrend =
  | { readonly kind: "none" }
  /** Too many recent runs have no load. */
  | { readonly kind: "gaps"; readonly missing: number; readonly runs: number }
  /** Not enough history yet: this is week `week` of the `of` it needs. */
  | { readonly kind: "building"; readonly week: number; readonly of: number }
  | {
      readonly kind: "trend";
      readonly early: boolean;
      /** One per day, from the first day with enough history. */
      readonly points: readonly TrendPoint[];
      readonly value: number;
      /** Against four weeks ago, once there is a value for then. */
      readonly change?: number;
    };

/**
 * Average daily training load, weighted towards recent days. It says how much the runner has
 * trained, not how fast they are. The average starts from the mean load of the first six weeks
 * and is shown only after them: starting from zero would draw a climb for anyone whose history
 * begins when they install ClearPace.
 */
export function fitnessTrend(activities: readonly ActivityNote[], today: string): FitnessTrend {
  const runs = activities.filter((a) => isRun(a) && a.date <= today);
  if (runs.length === 0) return { kind: "none" };

  const recentFrom = addDays(today, -FITNESS_TREND.settledDays);
  const recent = runs.filter((r) => r.date > recentFrom);
  const missing = recent.filter((r) => r.load === undefined).length;
  if (missing > recent.length * FITNESS_TREND.maxMissingShare) {
    return { kind: "gaps", missing, runs: recent.length };
  }

  const loads = new Map<string, number>();
  for (const run of runs) loads.set(run.date, (loads.get(run.date) ?? 0) + (run.load ?? 0));
  const first = runs.reduce((min, r) => (r.date < min ? r.date : min), today);
  // Today counts once it has a run; before that it is not a rest day yet.
  const last = loads.has(today) ? today : addDays(today, -1);
  const history = daysBetween(first, last) + 1;
  if (history < FITNESS_TREND.days) {
    return {
      kind: "building",
      week: Math.floor((history - 1) / DAYS_PER_WEEK) + 1,
      of: FITNESS_TREND.days / DAYS_PER_WEEK,
    };
  }

  const daily = Array.from({ length: history }, (_, day) => {
    const date = addDays(first, day);
    return { date, load: loads.get(date) ?? 0 };
  });
  let value = mean(daily.slice(0, FITNESS_TREND.days).map((d) => d.load));
  const points: TrendPoint[] = [];
  daily.forEach(({ date, load }, day) => {
    value += (load - value) / FITNESS_TREND.days;
    if (day >= FITNESS_TREND.days - 1) points.push({ date, value });
  });
  const shown = Math.round(value);
  const before = points.at(-1 - FITNESS_TREND.changeDays);
  return {
    kind: "trend",
    early: history < FITNESS_TREND.settledDays,
    points,
    value: shown,
    ...(before ? { change: shown - Math.round(before.value) } : {}),
  };
}
