import type { MessageKey } from "../i18n/translator";
import type { Explanation } from "../paces/vdot";
import { isIsoDate, daysBetween, DAYS_PER_WEEK } from "../tracking/dates";
import { METRES_PER_KM, SECONDS_PER_MINUTE } from "../units/units";
import { slugify } from "../vault/paths";
import { RACE_DISTANCES } from "../vault/schema";
import {
  type RaceDistance,
  type MethodRegistry,
  builtInMethods,
  LONG_RUN_CAP_KM,
  RUN_CAP_MIN,
} from "./methods";
import { FEW_RUNS } from "./rules";
import {
  type WeekPattern,
  MAX_HARD_DAYS,
  MAX_STRENGTH_DAYS,
  weekPatternIssues,
  defaultWeekPattern,
  weekdayOf,
  patternCounts,
} from "./week-pattern";

/** What the runner tells the generator. */
export interface PlanInput {
  readonly name: string;
  readonly raceDistance: RaceDistance;
  readonly raceDate: string;
  /** First day the plan may start; the plan starts on the first day of a whole week after it. */
  readonly startDate: string;
  /** From a recent race or an estimate. */
  readonly vdot: number;
  /** What the runner runs a week now. */
  readonly weeklyVolume_m: number;
  readonly runningDays: number;
  readonly hardPerWeek: number;
  /** Strength sessions a week, 0 to 2; absent means none. */
  readonly strengthPerWeek?: number;
  /**
   * The weekdays the runner chose. When set, its days decide the three counts above;
   * absent means the suggested week for those counts.
   */
  readonly week?: WeekPattern;
  /** Method ids from the registry. */
  readonly intensity: string;
  readonly structure?: string;
  readonly pace?: string;
  /** Stored in the plan note for the runner; paces come from fitness score, not from this. */
  readonly goalTime_s?: number;
  /** Length of the plan being recalculated, so the weeks left keep its phases. */
  readonly fullWeeks?: number;
}

export const GENERATOR = {
  minRunningDays: 3,
  maxRunningDays: 7,
  maxHardPerWeek: MAX_HARD_DAYS,
  maxStrengthPerWeek: MAX_STRENGTH_DAYS,
  maxWeeks: 30,
  minVdot: 20,
  maxVdot: 90,
  /** Least weekly volume, km, to start a plan for each distance. */
  minWeekly_km: { "5k": 5, "10k": 8, half: 12, marathon: 20 },
  maxWeekly_km: 250,
  /** Shortest average run the plan accepts, km. */
  minRun_km: 2,
  /** Race-week runs stay under this share of the long-run cap, so the legs are fresh. */
  raceWeekRunShare: 0.5,
  /** No single run above this share of the week, just under where the long-run rule warns. */
  maxSessionShare: 0.34,
  /** The same with four running days or fewer, where even splits leave the long run short. */
  maxSessionShareFewRuns: 0.44,
  /** Relative size of a session within its week. */
  weight: { easy: 1, hard: 1.2, long: 2 },
  /** ± seconds per km around a target pace. */
  paceBand_s: 3,
  tempoBand_s: 5,
} as const;

/** Problems with the input, as messages; empty when a plan can be made. */
export function planInputIssues(
  input: PlanInput,
  registry: MethodRegistry = builtInMethods()
): Explanation[] {
  const issues: Explanation[] = [];
  const add = (key: MessageKey, vars: Explanation["vars"] = {}) => issues.push({ key, vars });
  const { runningDays, hardPerWeek, strengthPerWeek } = countsOf(input);
  if (slugify(input.name) === "") add("plan.input.name");
  if (!(RACE_DISTANCES as readonly string[]).includes(input.raceDistance))
    add("plan.input.distance");
  const structure = registry.get("structure", input.structure ?? "block");
  if (
    !structure ||
    !registry.get("intensity", input.intensity) ||
    !registry.get("pace", input.pace ?? "fitness-score")
  ) {
    add("plan.input.method");
  }
  if (input.raceDate === "" || input.startDate === "") {
    add("plan.input.dates-missing");
  } else if (!isIsoDate(input.raceDate) || !isIsoDate(input.startDate)) {
    add("plan.input.dates");
  } else if (structure) {
    const weeks = weeksUntil(input.startDate, input.raceDate);
    const least = input.fullWeeks === undefined ? structure.minWeeks : structure.minWeeksLeft;
    const min = Math.max(1, least[input.raceDistance] ?? 1);
    if (weeks < min) add("plan.input.weeks-short", { weeks: Math.max(0, weeks), min });
    if (weeks > GENERATOR.maxWeeks)
      add("plan.input.weeks-long", { weeks, max: GENERATOR.maxWeeks });
  }
  if (
    input.goalTime_s !== undefined &&
    !(Number.isFinite(input.goalTime_s) && input.goalTime_s > 0)
  ) {
    add("plan.input.goal");
  }
  if (!within(input.vdot, GENERATOR.minVdot, GENERATOR.maxVdot)) {
    add("plan.input.vdot", { min: GENERATOR.minVdot, max: GENERATOR.maxVdot });
  }
  const minWeekly = GENERATOR.minWeekly_km[input.raceDistance] ?? 0;
  if (
    !within(input.weeklyVolume_m, minWeekly * METRES_PER_KM, GENERATOR.maxWeekly_km * METRES_PER_KM)
  ) {
    add("plan.input.volume", { min: minWeekly, max: GENERATOR.maxWeekly_km });
  } else if (
    within(runningDays, GENERATOR.minRunningDays, GENERATOR.maxRunningDays) &&
    within(input.vdot, GENERATOR.minVdot, GENERATOR.maxVdot)
  ) {
    const maxForDays = Math.floor(maxWeeklyVolume_m(input, registry) / METRES_PER_KM);
    if (input.weeklyVolume_m > maxForDays * METRES_PER_KM) {
      add("plan.input.volume-days", { max: maxForDays, days: runningDays });
    } else if (input.weeklyVolume_m < runningDays * GENERATOR.minRun_km * METRES_PER_KM) {
      add("plan.input.volume-per-run", {
        min: runningDays * GENERATOR.minRun_km,
        days: runningDays,
      });
    }
  }
  if (
    !Number.isInteger(runningDays) ||
    !within(runningDays, GENERATOR.minRunningDays, GENERATOR.maxRunningDays)
  ) {
    add("plan.input.days", { min: GENERATOR.minRunningDays, max: GENERATOR.maxRunningDays });
  }
  if (!Number.isInteger(hardPerWeek) || !within(hardPerWeek, 0, GENERATOR.maxHardPerWeek)) {
    add("plan.input.hard", { max: GENERATOR.maxHardPerWeek });
  }
  if (
    !Number.isInteger(strengthPerWeek) ||
    !within(strengthPerWeek, 0, GENERATOR.maxStrengthPerWeek)
  ) {
    add("plan.input.strength", { max: GENERATOR.maxStrengthPerWeek });
  }
  if (input.week) issues.push(...weekPatternIssues(input.week));
  return issues;
}

export interface RunCaps {
  readonly long: number;
  readonly other: number;
}

/** Longest long run and longest other run, m: the distance cap, or the time cap if shorter. */
export function runCaps(input: PlanInput, registry: MethodRegistry): RunCaps {
  const distanceCap = (LONG_RUN_CAP_KM[input.raceDistance] ?? 0) * METRES_PER_KM;
  const easy = registry.get("pace", input.pace ?? "fitness-score")?.paces(input.vdot).easy_s_per_km;
  if (!easy) return { long: distanceCap, other: distanceCap };
  const within_m = (minutes: number) =>
    ((minutes * SECONDS_PER_MINUTE) / ((easy[0] + easy[1]) / 2)) * METRES_PER_KM;
  const longMin = input.raceDistance === "marathon" ? RUN_CAP_MIN.marathonLong : RUN_CAP_MIN.long;
  return {
    long: Math.min(distanceCap, within_m(longMin)),
    other: Math.min(distanceCap, within_m(RUN_CAP_MIN.other)),
  };
}

export const maxShare = (runningDays: number): number =>
  runningDays <= FEW_RUNS ? GENERATOR.maxSessionShareFewRuns : GENERATOR.maxSessionShare;

/** The most a week can hold on the runner's days with every run within its caps, m. */
export function maxWeeklyVolume_m(
  input: PlanInput,
  registry: MethodRegistry = builtInMethods()
): number {
  const { runningDays } = countsOf(input);
  const caps = runCaps(input, registry);
  const others = (runningDays - 1) * caps.other;
  const share = maxShare(runningDays);
  return others + Math.min(caps.long, (others * share) / (1 - share));
}

/** The input's week: the one chosen, else the suggested one for its counts. */
export function patternOf(input: PlanInput): WeekPattern {
  return (
    input.week ??
    defaultWeekPattern(
      weekdayOf(input.raceDate),
      input.runningDays,
      input.hardPerWeek,
      input.strengthPerWeek ?? 0
    )
  );
}

/** Sessions a week, from the chosen week when there is one. */
export function countsOf(input: PlanInput): ReturnType<typeof patternCounts> {
  return input.week
    ? patternCounts(input.week)
    : {
        runningDays: input.runningDays,
        hardPerWeek: input.hardPerWeek,
        strengthPerWeek: input.strengthPerWeek ?? 0,
      };
}

/** Whole weeks that end on race day and start on or after `start`. */
export function weeksUntil(start: string, raceDate: string): number {
  return Math.floor((daysBetween(start, raceDate) + 1) / DAYS_PER_WEEK);
}

function within(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}
