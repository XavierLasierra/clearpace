import type { Explanation } from "../paces/vdot";
import { DAYS_PER_WEEK } from "../tracking/dates";
import { WEEKDAYS } from "../vault/schema";

export type Weekday = (typeof WEEKDAYS)[number];

/** The runner's week: which weekdays they run, run long, run hard and lift. */
export interface WeekPattern {
  readonly run: readonly Weekday[];
  readonly long: Weekday;
  readonly hard: readonly Weekday[];
  readonly strength: readonly Weekday[];
}

/** Day of a plan week that holds the race: weeks end on the race's weekday. */
export const RACE_DAY = DAYS_PER_WEEK - 1;
/** Hard sessions at most a week; also the generator's limit. */
export const MAX_HARD_DAYS = 2;
/** Strength sessions at most a week; also the generator's limit. */
export const MAX_STRENGTH_DAYS = 2;

/** Plan-week days (0-6, the race weekday last) that are run, per running days a week. */
const RUN_DAYS: Readonly<Record<number, readonly number[]>> = {
  3: [1, 3, 6],
  4: [1, 3, 4, 6],
  5: [0, 1, 3, 4, 6],
  6: [0, 1, 2, 3, 4, 6],
  7: [0, 1, 2, 3, 4, 5, 6],
};
/** Two days apart, so hard sessions never fall on consecutive days. */
const HARD_DAYS = [1, 3] as const;

/** The weekday of an ISO date. */
export function weekdayOf(date: string): Weekday {
  const sundayFirst = new Date(Date.parse(`${date}T00:00:00Z`)).getUTCDay();
  return WEEKDAYS[(sundayFirst + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK] ?? "mon";
}

/** A weekday as a day of the plan week (0-6), where the race's weekday is the last. */
export function planDay(day: Weekday, raceDay: Weekday): number {
  const offset = WEEKDAYS.indexOf(day) - WEEKDAYS.indexOf(raceDay) + RACE_DAY;
  return (offset + DAYS_PER_WEEK) % DAYS_PER_WEEK;
}

function weekdayAt(day: number, raceDay: Weekday): Weekday {
  const index = (WEEKDAYS.indexOf(raceDay) + 1 + day) % DAYS_PER_WEEK;
  return WEEKDAYS[index] ?? "mon";
}

/** Weekdays without repeats, Monday first. */
export function sortWeekdays(days: readonly Weekday[]): Weekday[] {
  return WEEKDAYS.filter((d) => days.includes(d));
}

/**
 * The week ClearPace suggests for a race weekday and counts: the long run on the race's
 * weekday, hard days two apart, and strength first on the afternoon of a hard day, then on a
 * rest day, then on an easy day; never on or the day before the long run or a hard day.
 */
export function defaultWeekPattern(
  raceDay: Weekday,
  runningDays: number,
  hardPerWeek: number,
  strengthPerWeek = 0
): WeekPattern {
  const run = RUN_DAYS[runningDays] ?? RUN_DAYS[4] ?? [];
  const hard = HARD_DAYS.slice(0, Math.max(0, hardPerWeek));
  const isHard = (d: number) => (hard as readonly number[]).includes(d);
  const beforeKey = (d: number) => d + 1 === RACE_DAY || isHard(d + 1);
  const days = Array.from({ length: RACE_DAY }, (_, d) => d);
  const strength = [
    ...hard,
    ...days.filter((d) => !run.includes(d) && !beforeKey(d)),
    ...run.filter((d) => d !== RACE_DAY && !isHard(d) && !beforeKey(d)),
  ].slice(0, Math.max(0, strengthPerWeek));
  const named = (list: readonly number[]) => sortWeekdays(list.map((d) => weekdayAt(d, raceDay)));
  return { run: named(run), long: raceDay, hard: named(hard), strength: named(strength) };
}

/** Run, hard and strength sessions a week in a pattern. */
export function patternCounts(week: WeekPattern): {
  runningDays: number;
  hardPerWeek: number;
  strengthPerWeek: number;
} {
  return {
    runningDays: new Set(week.run).size,
    hardPerWeek: new Set(week.hard).size,
    strengthPerWeek: new Set(week.strength).size,
  };
}

/** What makes a pattern impossible to plan; counts are checked with the rest of the input. */
export function weekPatternIssues(week: WeekPattern): Explanation[] {
  const issues: Explanation[] = [];
  if (!week.run.includes(week.long)) issues.push({ key: "plan.input.long-day", vars: {} });
  if (week.hard.some((d) => d === week.long || !week.run.includes(d))) {
    issues.push({ key: "plan.input.hard-days", vars: {} });
  }
  if (week.strength.includes(week.long)) {
    issues.push({ key: "plan.input.strength-days", vars: {} });
  }
  return issues;
}
