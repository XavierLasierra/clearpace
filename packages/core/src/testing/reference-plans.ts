import type { PlanShape, PlanWeek } from "../plans/rules";

/**
 * Popular published plans as summary metrics only (D-011): weekly volume, longest run and
 * quality sessions per week, never the plan text. The last week is race week, without the
 * race. Hard sessions count tune-up races and the goal race.
 */
const METRES_PER_MILE = 1609.344;

function miles(totals: number[], longest: number[], hard: number[]): PlanWeek[] {
  return totals.map((total, i) => ({
    distance_m: Math.round(total * METRES_PER_MILE),
    long_run_m: Math.round((longest[i] ?? 0) * METRES_PER_MILE),
    hard_sessions: hard[i] ?? 0,
  }));
}

/** A week in km; one hard session on each listed day. */
function km(distance: number, longest: number, hardDays: number[]): PlanWeek {
  return {
    distance_m: distance * 1000,
    long_run_m: longest * 1000,
    hard_sessions: hardDays.length,
    hard_days: hardDays,
  };
}

export interface ReferencePlan {
  readonly name: string;
  readonly source: string;
  readonly plan: PlanShape;
}

/** Read from the plan pages on 2026-12-12; mile tables, cross-training and walks as 0. */
export const HIGDON_PLANS: readonly ReferencePlan[] = [
  {
    name: "Hal Higdon Novice 1 marathon",
    source: "https://www.halhigdon.com/training-programs/marathon-training/novice-1-marathon/",
    plan: {
      race_distance: "marathon",
      weeks: miles(
        [15, 16, 15, 19, 21, 18, 24, 12, 24, 29, 32, 29, 36, 33, 40, 29, 21, 9],
        [6, 7, 5, 9, 10, 7, 12, 6, 10, 15, 16, 12, 18, 14, 20, 12, 8, 4],
        [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]
      ),
    },
  },
  {
    name: "Hal Higdon Novice 1 half marathon",
    source:
      "https://www.halhigdon.com/training-programs/half-marathon-training/novice-1-half-marathon/",
    plan: {
      race_distance: "half",
      weeks: miles(
        [12, 12, 14, 14, 16, 10, 19, 20, 13, 22, 23, 9],
        [4, 4, 5, 5, 6, 4, 7, 8, 5, 9, 10, 4],
        [0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1]
      ),
    },
  },
  {
    name: "Hal Higdon Novice 10K",
    source: "https://www.halhigdon.com/training-programs/10k-training/novice-10k/",
    plan: {
      race_distance: "10k",
      weeks: miles(
        [7.5, 8, 8.5, 9, 9.5, 10, 10.5, 5],
        [3, 3.5, 4, 4, 4.5, 5, 5.5, 3],
        [0, 0, 0, 0, 0, 0, 0, 1]
      ),
    },
  },
  {
    name: "Hal Higdon Novice 5K",
    source: "https://www.halhigdon.com/training-programs/5k-training/novice-5k/",
    plan: {
      race_distance: "5k",
      weeks: miles(
        [4.5, 5, 5.5, 6, 7, 7.5, 8, 5],
        [1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3],
        [0, 0, 0, 0, 0, 0, 0, 1]
      ),
    },
  },
];

/**
 * The owner's hand-written plan (vault note "Half Marathon 2027"), read with parsePlanTable on
 * 2026-12-12. The week of 2026-12-28 has the 10K race as its longest run.
 */
export const OWNER_HALF_2027: ReferencePlan = {
  name: "Half Marathon 2027 (owner)",
  source: "vault: Areas/Running/Half Marathon 2027.md",
  plan: {
    race_distance: "half",
    weeks: [
      km(32, 12, []),
      km(23, 13, [8]),
      km(38, 14, [15]),
      km(39, 14, [22]),
      km(45, 15, [29]),
      km(50, 17, [36]),
      km(39, 14, [45]),
      km(47, 16, [50]),
      km(54, 18, [57]),
      km(58, 20, [64]),
      km(51, 21, [71]),
      km(38, 14, [78]),
      km(21, 8, [85, 90]),
    ],
  },
};

/**
 * Plans from books, as peak figures from secondary sources only. They are not complete
 * enough for checkPlan; the owner checks them against the books (vault: ClearPace Open
 * Questions).
 */
export const BOOK_PLAN_PEAKS = [
  {
    name: "Pfitzinger 18/55 (Advanced Marathoning)",
    race_distance: "marathon",
    weeks: 18,
    peak_week_m: Math.round(55 * METRES_PER_MILE),
    taper_weeks: 3,
    verified: false,
  },
  {
    name: "Hansons Marathon Method, beginner",
    race_distance: "marathon",
    weeks: 18,
    peak_long_run_m: Math.round(16 * METRES_PER_MILE),
    long_run_max_share: 0.3,
    verified: false,
  },
] as const;
