import type { PlanNote } from "../vault/schema";
import { DAYS_PER_WEEK } from "../tracking/dates";

/**
 * Safety rules every plan is checked against (D-011, TSK-003). Thresholds and their sources
 * are in docs/plan-rules.md; change both together.
 */

/** One week of a plan, reduced to what the rules need. */
export interface PlanWeek {
  /** Planned running distance, without the goal race itself. */
  readonly distance_m: number;
  readonly long_run_m: number;
  /** Runs in the week; without it, the stricter long-run share applies. */
  readonly runs?: number;
  /** Quality sessions: tempo, threshold, intervals, repetition, fartlek, tests and races. */
  readonly hard_sessions: number;
  /** Days of the hard sessions, 0-based from the plan's first day (day 7 is week 2). */
  readonly hard_days?: readonly number[];
}

export interface PlanShape {
  readonly race_distance: PlanNote["race_distance"];
  /** In order; the last week is race week. */
  readonly weeks: readonly PlanWeek[];
}

export type RuleId =
  | "volume-progression"
  | "down-weeks"
  | "long-run-share"
  | "hard-sessions"
  | "hard-spacing"
  | "taper-length"
  | "taper-volume";

export interface RuleFinding {
  readonly rule: RuleId;
  /** "warn" asks for a look; "fail" means the plan breaks the rule. */
  readonly level: "warn" | "fail";
  /** 1-based week the finding is about. */
  readonly week: number;
  /** The measured value the threshold was compared with (a share, a count, a length). */
  readonly value: number;
}

/** Up to this many runs a week, the long run may take a larger share. */
export const FEW_RUNS = 4;

export const RULES = {
  /** A week may rise this much above the highest week before it… */
  progressionWarnShare: 0.1,
  progressionFailShare: 0.3,
  /** …but small plans may add this much regardless, so 8 km to 12 km is not a 50% jump. */
  progressionWarnFloor_m: 5000,
  progressionFailFloor_m: 10_000,
  /** A week at least this much below the highest week so far counts as a down week. */
  downWeekCut: 0.08,
  /** Build weeks allowed in a row without a down week, in plans at least this long. */
  maxWeeksWithoutDown: 5,
  downWeeksMinPlanWeeks: 12,
  longRunWarnShare: 0.35,
  longRunWarnShareFewRuns: 0.45,
  longRunFailShare: 0.55,
  hardWarnPerWeek: 2,
  hardFailPerWeek: 3,
  /** Mean taper-week volume, as a cut from the peak week. */
  taperCutWarnMin: 0.41,
  taperCutWarnMax: 0.6,
  taperCutFailMin: 0.2,
  taperCutFailMax: 0.85,
  taperWeeks: { "5k": [1, 2], "10k": [1, 2], half: [1, 2], marathon: [2, 3] },
  taperFailMaxWeeks: 4,
} as const;

/** Throws RangeError for a plan with no weeks or a distance that is negative or not finite. */
export function checkPlan(plan: PlanShape): RuleFinding[] {
  if (plan.weeks.length === 0) throw new RangeError("A plan needs at least one week.");
  for (const week of plan.weeks) {
    for (const value of [week.distance_m, week.long_run_m, week.hard_sessions]) {
      if (!Number.isFinite(value) || value < 0) {
        throw new RangeError(`Plan weeks need finite, non-negative values, got ${value}.`);
      }
    }
  }
  return [
    ...volumeProgression(plan),
    ...downWeeks(plan),
    ...longRunShare(plan),
    ...hardSessions(plan),
    ...hardSpacing(plan),
    ...taper(plan),
  ];
}

function volumeProgression({ weeks }: PlanShape): RuleFinding[] {
  const findings: RuleFinding[] = [];
  let highest = weeks[0]?.distance_m ?? 0;
  weeks.forEach((week, i) => {
    if (i === 0) return;
    const rise = week.distance_m - highest;
    const share = highest > 0 ? rise / highest : rise > 0 ? Number.POSITIVE_INFINITY : 0;
    const level =
      share > RULES.progressionFailShare && rise > RULES.progressionFailFloor_m
        ? "fail"
        : share > RULES.progressionWarnShare && rise > RULES.progressionWarnFloor_m
          ? "warn"
          : undefined;
    if (level) findings.push({ rule: "volume-progression", level, week: i + 1, value: share });
    highest = Math.max(highest, week.distance_m);
  });
  return findings;
}

function downWeeks({ weeks }: PlanShape): RuleFinding[] {
  if (weeks.length < RULES.downWeeksMinPlanWeeks) return [];
  const build = weeks.slice(0, weeks.length - taperLength(weeks));
  let highest = 0;
  let run = 0;
  for (const [i, week] of build.entries()) {
    const down = highest > 0 && week.distance_m <= highest * (1 - RULES.downWeekCut);
    run = down ? 0 : run + 1;
    highest = Math.max(highest, week.distance_m);
    if (run > RULES.maxWeeksWithoutDown) {
      return [{ rule: "down-weeks", level: "fail", week: i + 1, value: run }];
    }
  }
  return [];
}

function longRunShare({ weeks }: PlanShape): RuleFinding[] {
  return weeks.slice(0, -1).flatMap((week, i): RuleFinding[] => {
    if (week.distance_m === 0) return [];
    const share = week.long_run_m / week.distance_m;
    if (share > RULES.longRunFailShare) {
      return [{ rule: "long-run-share", level: "fail", week: i + 1, value: share }];
    }
    const warnAbove =
      week.runs !== undefined && week.runs <= FEW_RUNS
        ? RULES.longRunWarnShareFewRuns
        : RULES.longRunWarnShare;
    if (share > warnAbove) {
      return [{ rule: "long-run-share", level: "warn", week: i + 1, value: share }];
    }
    return [];
  });
}

function hardSessions({ weeks }: PlanShape): RuleFinding[] {
  return weeks.flatMap((week, i): RuleFinding[] => {
    const count = week.hard_sessions;
    if (count > RULES.hardFailPerWeek) {
      return [{ rule: "hard-sessions", level: "fail", week: i + 1, value: count }];
    }
    if (count > RULES.hardWarnPerWeek) {
      return [{ rule: "hard-sessions", level: "warn", week: i + 1, value: count }];
    }
    return [];
  });
}

/** Hard sessions on back-to-back days leave no easy day between them. */
function hardSpacing({ weeks }: PlanShape): RuleFinding[] {
  const days = weeks.flatMap((week) => week.hard_days ?? []).sort((a, b) => a - b);
  const findings: RuleFinding[] = [];
  for (let i = 1; i < days.length; i++) {
    const day = days[i] ?? 0;
    const gap = day - (days[i - 1] ?? 0);
    if (gap <= 1) {
      findings.push({
        rule: "hard-spacing",
        level: "warn",
        week: Math.floor(day / DAYS_PER_WEEK) + 1,
        value: gap,
      });
    }
  }
  return findings;
}

/** Weeks after the last peak week, race week included. */
function taperLength(weeks: readonly PlanWeek[]): number {
  let peak = 0;
  weeks.forEach((week, i) => {
    if (week.distance_m >= (weeks[peak]?.distance_m ?? 0)) peak = i;
  });
  return weeks.length - 1 - peak;
}

function taper(plan: PlanShape): RuleFinding[] {
  const { weeks } = plan;
  const length = taperLength(weeks);
  const raceWeek = weeks.length;
  const findings: RuleFinding[] = [];
  const [min, max] = RULES.taperWeeks[plan.race_distance];
  if (length === 0 || length > RULES.taperFailMaxWeeks) {
    findings.push({ rule: "taper-length", level: "fail", week: raceWeek, value: length });
  } else if (length < min || length > max) {
    findings.push({ rule: "taper-length", level: "warn", week: raceWeek, value: length });
  }
  if (length === 0) return findings;

  const peak = Math.max(...weeks.map((w) => w.distance_m));
  const taperWeeks = weeks.slice(-length);
  const mean = taperWeeks.reduce((sum, w) => sum + w.distance_m, 0) / taperWeeks.length;
  const cut = peak > 0 ? 1 - mean / peak : 0;
  if (cut < RULES.taperCutFailMin || cut > RULES.taperCutFailMax) {
    findings.push({ rule: "taper-volume", level: "fail", week: raceWeek, value: cut });
  } else if (cut < RULES.taperCutWarnMin || cut > RULES.taperCutWarnMax) {
    findings.push({ rule: "taper-volume", level: "warn", week: raceWeek, value: cut });
  }
  return findings;
}
