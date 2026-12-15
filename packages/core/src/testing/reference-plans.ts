import type { PlanShape, PlanWeek } from "../plans/rules";
import { METRES_PER_KM } from "../units/units";
import { DAYS_PER_WEEK } from "../tracking/dates";

/**
 * Made-up sample plans for testing the safety rules and generator without external or
 * copyrighted plans. The last week is race week, without the goal race distance.
 */

type WeekSpec = readonly [distance_km: number, long_km: number, hardDaysOfWeek: readonly number[]];

function buildWeeks(specs: readonly WeekSpec[]): PlanWeek[] {
  return specs.map(([distance, longest, days], w) => ({
    distance_m: distance * METRES_PER_KM,
    long_run_m: longest * METRES_PER_KM,
    hard_sessions: days.length,
    hard_days: days.map((d) => w * DAYS_PER_WEEK + d),
  }));
}

export interface ReferencePlan {
  readonly name: string;
  readonly source: string;
  readonly runningDays: number;
  readonly hardPerWeek: number;
  readonly plan: PlanShape;
}

export const SAMPLE_PLANS: readonly ReferencePlan[] = [
  {
    name: "Sample 5K plan (made up)",
    source: "made up for tests",
    runningDays: 3,
    hardPerWeek: 1,
    plan: {
      race_distance: "5k",
      weeks: buildWeeks([
        [20, 6, [1]],
        [22, 7, [1, 3]],
        [18, 6, [1]],
        [24, 8, [1, 3]],
        [26, 8, [1, 3]],
        [28, 9, [1, 3]],
        [20, 6, [1]],
        [11, 3, [1, 6]],
      ]),
    },
  },
  {
    name: "Sample 10K plan (made up)",
    source: "made up for tests",
    runningDays: 4,
    hardPerWeek: 1,
    plan: {
      race_distance: "10k",
      weeks: buildWeeks([
        [25, 8, [1]],
        [27, 9, [1, 3]],
        [29, 9, [1, 3]],
        [24, 8, [1]],
        [31, 10, [1, 3]],
        [34, 11, [1, 3]],
        [37, 12, [1, 3]],
        [40, 13, [1, 3]],
        [28, 9, [1]],
        [16, 5, [1, 6]],
      ]),
    },
  },
  {
    name: "Sample half marathon plan (made up)",
    source: "made up for tests",
    runningDays: 4,
    hardPerWeek: 1,
    plan: {
      race_distance: "half",
      weeks: buildWeeks([
        [30, 9, [1]],
        [33, 10, [1, 3]],
        [36, 11, [1, 3]],
        [30, 9, [1]],
        [39, 12, [1, 3]],
        [42, 13, [1, 3]],
        [46, 15, [1, 3]],
        [38, 12, [1]],
        [50, 16, [1, 3]],
        [54, 18, [1, 3]],
        [38, 12, [1]],
        [22, 7, [1, 6]],
      ]),
    },
  },
  {
    name: "Sample marathon plan (made up)",
    source: "made up for tests",
    runningDays: 5,
    hardPerWeek: 1,
    plan: {
      race_distance: "marathon",
      weeks: buildWeeks([
        [40, 12, [1]],
        [44, 14, [1, 3]],
        [48, 15, [1, 3]],
        [40, 12, [1]],
        [52, 17, [1, 3]],
        [57, 18, [1, 3]],
        [62, 20, [1, 3]],
        [52, 16, [1]],
        [68, 22, [1, 3]],
        [74, 24, [1, 3]],
        [80, 26, [1, 3]],
        [66, 20, [1]],
        [86, 29, [1, 3]],
        [64, 20, [1]],
        [48, 15, [1]],
        [30, 10, [1, 6]],
      ]),
    },
  },
];
