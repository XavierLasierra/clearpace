import type { MessageKey } from "../i18n/translator";
import type { Explanation } from "../paces/vdot";
import { RACE_DISTANCE_M } from "../paces/load";
import { formatPaceRange, type PaceRange } from "../units/pace-range";
import { addDays, daysBetween, isIsoDate, DAYS_PER_WEEK } from "../tracking/dates";
import { formatKm, METRES_PER_KM, metres, SECONDS_PER_MINUTE } from "../units/units";
import { slugify } from "../vault/paths";
import { stepsFor } from "../workouts/templates";
import type { WorkoutItem } from "../workouts/workout";
import { RACE_DISTANCES, type SessionSlot } from "../vault/schema";
import {
  builtInMethods,
  HARD_SESSION_TYPES,
  LONG_RUN_CAP_KM,
  RUN_CAP_MIN,
  type MethodRegistry,
  type Phase,
  type RaceDistance,
  type SessionType,
} from "./methods";
import { FEW_RUNS, type PlanShape, type PlanWeek } from "./rules";
import {
  defaultWeekPattern,
  MAX_HARD_DAYS,
  MAX_STRENGTH_DAYS,
  patternCounts,
  planDay,
  RACE_DAY,
  sortWeekdays,
  type Weekday,
  type WeekPattern,
  weekdayOf,
  weekPatternIssues,
} from "./week-pattern";

/** What the runner tells the generator (TSK-007). */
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

export interface GeneratedSession {
  readonly date: string;
  /** 0-based day from the plan's first day. */
  readonly day: number;
  readonly type: SessionType;
  /** 0 for strength, which is measured in time. */
  readonly distance_m: number;
  /** Set for strength sessions. */
  readonly duration_s?: number;
  readonly slot?: SessionSlot;
  /** [fastest, slowest] s/km; none for sessions run by feel. */
  readonly pace_s_per_km?: PaceRange;
  /** The workout's steps; none for strength. */
  readonly steps?: readonly WorkoutItem[];
  readonly title: Explanation;
  /** One paragraph: what the session is for, then what this phase of the plan is for. */
  readonly why: readonly Explanation[];
}

export interface GeneratedWeek {
  readonly phase: Phase;
  /** Planned volume, without the goal race. */
  readonly distance_m: number;
  readonly sessions: readonly GeneratedSession[];
}

export interface GeneratedPlan {
  readonly id: string;
  readonly input: PlanInput;
  /** "block, polarized, fitness-score": the methods the plan was made with. */
  readonly method: string;
  readonly startDate: string;
  /** The weekdays the plan was laid out on. */
  readonly week: WeekPattern;
  readonly weeks: readonly GeneratedWeek[];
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

const ROUND_TO_M = 100;
/**
 * Strength minutes: full sessions while building, lighter ones as the race nears, none in race
 * week (see the "Strength training" method note).
 */
export const STRENGTH_MIN = { full: 40, maintain: 25, light: 20 } as const;
const STRENGTH_METHOD = "strength";

const TITLE: Record<SessionType, MessageKey> = {
  easy: "plan.title.easy",
  recovery: "plan.title.recovery",
  long: "plan.title.long",
  steady: "plan.title.steady",
  tempo: "plan.title.tempo",
  threshold: "plan.title.threshold",
  intervals: "plan.title.intervals",
  repetition: "plan.title.repetition",
  fartlek: "plan.title.fartlek",
  test: "plan.title.test",
  race: "plan.title.race",
  strength: "plan.title.strength",
};
const WHY: Record<SessionType, MessageKey> = {
  easy: "plan.why.easy",
  recovery: "plan.why.recovery",
  long: "plan.why.long",
  steady: "plan.why.steady",
  tempo: "plan.why.tempo",
  threshold: "plan.why.threshold",
  intervals: "plan.why.intervals",
  repetition: "plan.why.repetition",
  fartlek: "plan.why.fartlek",
  test: "plan.why.test",
  race: "plan.why.race",
  strength: "plan.why.strength",
};
const PHASE_WHY: Record<Phase, MessageKey> = {
  base: "plan.phase.base.why",
  build: "plan.phase.build.why",
  specific: "plan.phase.specific.why",
  taper: "plan.phase.taper.why",
};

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

/** Longest long run and longest other run, m: the distance cap, or the time cap if shorter. */
function runCaps(
  input: PlanInput,
  registry: MethodRegistry
): { readonly long: number; readonly other: number } {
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

const maxShare = (runningDays: number): number =>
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

/**
 * A deterministic plan from the input (D-003): the structure sets each week's phase and
 * volume, the intensity model its quality sessions, the pace model their paces. Throws
 * RangeError when `planInputIssues` reports a problem.
 */
export function generatePlan(
  input: PlanInput,
  registry: MethodRegistry = builtInMethods()
): GeneratedPlan {
  const issues = planInputIssues(input, registry);
  if (issues.length > 0) {
    throw new RangeError(`Cannot generate a plan: ${issues.map((i) => i.key).join(", ")}.`);
  }
  const structure = registry.get("structure", input.structure ?? "block");
  const intensity = registry.get("intensity", input.intensity);
  const pace = registry.get("pace", input.pace ?? "fitness-score");
  if (!structure || !intensity || !pace) throw new RangeError("Unknown method.");

  const weekCount = weeksUntil(input.startDate, input.raceDate);
  const { runningDays, hardPerWeek, strengthPerWeek } = countsOf(input);
  const pattern = patternOf(input);
  const raceDay = weekdayOf(input.raceDate);
  const days = (list: readonly Weekday[]) =>
    [...new Set(list)].map((d) => planDay(d, raceDay)).sort((a, b) => a - b);
  const runDaysAll = days(pattern.run);
  const hardDays = days(pattern.hard);
  const strengthDaysAll = days(pattern.strength);
  const longDay = planDay(pattern.long, raceDay);
  const startDate = addDays(input.raceDate, -weekCount * DAYS_PER_WEEK + 1);
  const paces = pace.paces(input.vdot);
  const raceDistance_m = RACE_DISTANCE_M[input.raceDistance];
  const racePace = pace.raceTime_s(input.vdot, raceDistance_m) / (raceDistance_m / METRES_PER_KM);
  const outline = structure.weeks({
    raceDistance: input.raceDistance,
    weeks: weekCount,
    weeklyVolume_m: input.weeklyVolume_m,
    maxWeekly_m: maxWeeklyVolume_m(input, registry),
    ...(input.fullWeeks === undefined ? {} : { fullWeeks: input.fullWeeks }),
  });
  const runCap = runCaps(input, registry);

  const easy: PaceRange = [paces.easy_s_per_km[1], paces.easy_s_per_km[0]];
  const paceFor = (type: SessionType): PaceRange | undefined => {
    const band = (centre: number, width: number) => [centre - width, centre + width] as const;
    switch (type) {
      case "easy":
      case "recovery":
      case "long":
        return easy;
      case "steady":
      case "tempo":
        return band(paces.marathon_s_per_km, GENERATOR.tempoBand_s);
      case "threshold":
        return band(paces.threshold_s_per_km, GENERATOR.paceBand_s);
      case "intervals":
        return band(paces.interval_s_per_km, GENERATOR.paceBand_s);
      case "repetition":
        return band(paces.repetition_s_per_km, GENERATOR.paceBand_s);
      case "race":
        return [racePace, racePace];
      default:
        return undefined;
    }
  };

  const weeks = outline.map((week, w): GeneratedWeek => {
    const raceWeek = w === outline.length - 1;
    // In race week the race takes its day, and the long-run day is an easy run.
    const runDays = runDaysAll.filter((d) => !raceWeek || d < RACE_DAY);
    // Race week keeps one short quality session early on, to stay sharp.
    const hard = intensity.hardSessions(
      week.phase,
      input.raceDistance,
      raceWeek ? Math.min(1, hardPerWeek) : hardPerWeek
    );
    const types = runDays.map((d): SessionType => {
      const at = hardDays.indexOf(d);
      const hardType = at >= 0 ? hard[at] : undefined;
      if (hardType) return hardType;
      return d === longDay && !raceWeek ? "long" : "easy";
    });
    const weights = types.map((type) =>
      type === "long"
        ? GENERATOR.weight.long
        : type === "easy"
          ? GENERATOR.weight.easy
          : GENERATOR.weight.hard
    );
    // The long-run rule skips race week; there, every run stays short instead.
    const shareCap = raceWeek
      ? runCap.long * GENERATOR.raceWeekRunShare
      : week.distance_m * maxShare(runningDays);
    const caps = types.map((type) =>
      Math.min(shareCap, type === "long" ? runCap.long : runCap.other)
    );
    const distances = roundKeepingTotal(allocate(week.distance_m, weights, caps));

    const session = (d: number, type: SessionType, distance_m: number): GeneratedSession => {
      const day = w * DAYS_PER_WEEK + d;
      const range = paceFor(type);
      const vars = range ? { pace: formatPaceRange(range) } : {};
      const steps = stepsFor(type, distance_m, range, easy);
      return {
        date: addDays(startDate, day),
        day,
        type,
        distance_m,
        ...(range ? { pace_s_per_km: range } : {}),
        ...(steps ? { steps } : {}),
        title: { key: TITLE[type], vars: { distance: formatKm(metres(distance_m)) } },
        why: [
          { key: WHY[type], vars },
          { key: PHASE_WHY[week.phase], vars: {} },
        ],
      };
    };
    const sessions = runDays
      .map((d, i) => session(d, types[i] ?? "easy", distances[i] ?? 0))
      .filter((s) => s.distance_m > 0);
    const minutes = strengthMinutes(week.phase, raceWeek, strengthPerWeek);
    strengthDaysAll.slice(0, minutes.length).forEach((d, i) => {
      // After a run on the same day, hours apart, so the run gets fresh legs.
      const slot: SessionSlot | undefined = runDays.includes(d) ? "afternoon" : undefined;
      const length = minutes[i] ?? STRENGTH_MIN.light;
      sessions.push({
        date: addDays(startDate, w * DAYS_PER_WEEK + d),
        day: w * DAYS_PER_WEEK + d,
        type: "strength",
        distance_m: 0,
        duration_s: length * SECONDS_PER_MINUTE,
        ...(slot ? { slot } : {}),
        title: { key: TITLE.strength, vars: { minutes: length } },
        why: [
          { key: length < STRENGTH_MIN.full ? "plan.why.strength-light" : WHY.strength, vars: {} },
          { key: PHASE_WHY[week.phase], vars: {} },
        ],
      });
    });
    // Stable: on a day with a run and strength, the run comes first.
    sessions.sort((a, b) => a.day - b.day);
    if (raceWeek) sessions.push(session(RACE_DAY, "race", raceDistance_m));
    return {
      phase: week.phase,
      distance_m: sum(sessions.filter((s) => s.type !== "race").map((s) => s.distance_m)),
      sessions,
    };
  });

  return {
    id: slugify(input.name),
    input,
    method: [
      structure.id,
      intensity.id,
      pace.id,
      ...(strengthPerWeek > 0 ? [STRENGTH_METHOD] : []),
    ].join(", "),
    startDate,
    week: {
      run: sortWeekdays(pattern.run),
      long: pattern.long,
      hard: sortWeekdays(pattern.hard),
      strength: sortWeekdays(pattern.strength),
    },
    weeks,
  };
}

/** The plan reduced to what the safety rules check. */
export function planShape(plan: GeneratedPlan): PlanShape {
  return {
    race_distance: plan.input.raceDistance,
    weeks: plan.weeks.map((week): PlanWeek => {
      const runs = week.sessions.filter((s) => s.type !== "race" && s.type !== "strength");
      const hard = week.sessions.filter((s) => HARD_SESSION_TYPES.has(s.type));
      return {
        distance_m: week.distance_m,
        long_run_m: Math.max(0, ...runs.map((s) => s.distance_m)),
        runs: runs.length,
        hard_sessions: hard.length,
        hard_days: hard.map((s) => s.day),
      };
    }),
  };
}

/** Minutes of each strength session in a week. */
function strengthMinutes(phase: Phase, raceWeek: boolean, perWeek: number): number[] {
  if (perWeek === 0 || raceWeek) return [];
  if (phase === "taper") return [STRENGTH_MIN.light];
  if (phase === "specific") return [STRENGTH_MIN.full, STRENGTH_MIN.maintain].slice(0, perWeek);
  return Array.from({ length: perWeek }, () => STRENGTH_MIN.full);
}

/** The input's week: the one chosen, else the suggested one for its counts. */
function patternOf(input: PlanInput): WeekPattern {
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
function countsOf(input: PlanInput): ReturnType<typeof patternCounts> {
  return input.week
    ? patternCounts(input.week)
    : {
        runningDays: input.runningDays,
        hardPerWeek: input.hardPerWeek,
        strengthPerWeek: input.strengthPerWeek ?? 0,
      };
}

/** Whole weeks that end on race day and start on or after `start`. */
function weeksUntil(start: string, raceDate: string): number {
  return Math.floor((daysBetween(start, raceDate) + 1) / DAYS_PER_WEEK);
}

/** Splits `total` by weight; a share over its cap is held at the cap and the rest re-split. */
function allocate(total: number, weights: readonly number[], caps: readonly number[]): number[] {
  const result = weights.map(() => 0);
  let free = weights.map((_, i) => i);
  let remaining = total;
  while (free.length > 0 && remaining > 0) {
    const weightSum = sum(free.map((i) => weights[i] ?? 0));
    const over = free.filter((i) => (remaining * (weights[i] ?? 0)) / weightSum > (caps[i] ?? 0));
    if (over.length === 0) {
      for (const i of free) result[i] = (remaining * (weights[i] ?? 0)) / weightSum;
      break;
    }
    for (const i of over) {
      result[i] = caps[i] ?? 0;
      remaining -= caps[i] ?? 0;
    }
    free = free.filter((i) => !over.includes(i));
  }
  return result;
}

/** Rounds to 100 m so the rounded total is the rounded sum: equal weeks stay equal. */
function roundKeepingTotal(distances: readonly number[]): number[] {
  const units = distances.map((d) => d / ROUND_TO_M);
  const floors = units.map(Math.floor);
  let extra = Math.round(sum(units)) - sum(floors);
  const order = units
    .map((u, i) => [u - Math.floor(u), i] as const)
    .sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (extra <= 0) break;
    floors[i] = (floors[i] ?? 0) + 1;
    extra--;
  }
  return floors.map((f) => f * ROUND_TO_M);
}

function within(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
