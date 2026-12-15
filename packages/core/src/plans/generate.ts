import type { MessageKey } from "../i18n/translator";
import type { Explanation } from "../paces/vdot";
import { RACE_DISTANCE_M } from "../paces/load";
import { addDays, daysBetween, isIsoDate } from "../tracking/dates";
import { formatKm, formatPace, metres, secondsPerKm } from "../units/units";
import { slugify } from "../vault/paths";
import { RACE_DISTANCES } from "../vault/schema";
import {
  builtInMethods,
  HARD_SESSION_TYPES,
  LONG_RUN_CAP_KM,
  type MethodRegistry,
  type Phase,
  type RaceDistance,
  type SessionType,
} from "./methods";
import type { PlanShape, PlanWeek } from "./rules";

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
  /** Method ids from the registry. */
  readonly intensity: string;
  readonly structure?: string;
  readonly pace?: string;
  /** Stored in the plan note for the runner; paces come from fitness score, not from this. */
  readonly goalTime_s?: number;
}

export interface GeneratedSession {
  readonly date: string;
  /** 0-based day from the plan's first day. */
  readonly day: number;
  readonly type: SessionType;
  readonly distance_m: number;
  /** [fastest, slowest] s/km; none for sessions run by feel. */
  readonly pace_s_per_km?: readonly [number, number];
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
  readonly weeks: readonly GeneratedWeek[];
}

export const GENERATOR = {
  minRunningDays: 3,
  maxRunningDays: 7,
  maxHardPerWeek: 2,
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
  /** No single run above this share of the week (long-run rule warns above 35%). */
  maxSessionShare: 0.34,
  /** Relative size of a session within its week. */
  weight: { easy: 1, hard: 1.2, long: 2 },
  /** ± seconds per km around a target pace. */
  paceBand_s: 3,
  tempoBand_s: 5,
} as const;

const DAYS_PER_WEEK = 7;
const KM = 1000;
/** Days of the week (0-6, the race weekday last) that are run, per running days a week. */
const RUN_DAYS: Readonly<Record<number, readonly number[]>> = {
  3: [1, 3, 6],
  4: [1, 3, 4, 6],
  5: [0, 1, 3, 4, 6],
  6: [0, 1, 2, 3, 4, 6],
  7: [0, 1, 2, 3, 4, 5, 6],
};
/** Two days apart, so hard sessions never fall on consecutive days. */
const HARD_DAYS = [1, 3] as const;
const LONG_DAY = 6;
const ROUND_TO_M = 100;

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
    const min = Math.max(1, structure.minWeeks[input.raceDistance] ?? 1);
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
  if (!within(input.weeklyVolume_m, minWeekly * KM, GENERATOR.maxWeekly_km * KM)) {
    add("plan.input.volume", { min: minWeekly, max: GENERATOR.maxWeekly_km });
  } else if (Number.isInteger(input.runningDays)) {
    // Each run stays under the long-run cap, so few days limit the weekly distance.
    const maxForDays = input.runningDays * (LONG_RUN_CAP_KM[input.raceDistance] ?? 0);
    if (input.weeklyVolume_m > maxForDays * KM) {
      add("plan.input.volume-days", { max: maxForDays, days: input.runningDays });
    } else if (input.weeklyVolume_m < input.runningDays * GENERATOR.minRun_km * KM) {
      add("plan.input.volume-per-run", {
        min: input.runningDays * GENERATOR.minRun_km,
        days: input.runningDays,
      });
    }
  }
  if (
    !Number.isInteger(input.runningDays) ||
    !within(input.runningDays, GENERATOR.minRunningDays, GENERATOR.maxRunningDays)
  ) {
    add("plan.input.days", { min: GENERATOR.minRunningDays, max: GENERATOR.maxRunningDays });
  }
  if (
    !Number.isInteger(input.hardPerWeek) ||
    !within(input.hardPerWeek, 0, GENERATOR.maxHardPerWeek)
  ) {
    add("plan.input.hard", { max: GENERATOR.maxHardPerWeek });
  }
  return issues;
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
  const startDate = addDays(input.raceDate, -weekCount * DAYS_PER_WEEK + 1);
  const paces = pace.paces(input.vdot);
  const raceDistance_m = RACE_DISTANCE_M[input.raceDistance];
  const racePace = pace.raceTime_s(input.vdot, raceDistance_m) / (raceDistance_m / KM);
  const outline = structure.weeks({
    raceDistance: input.raceDistance,
    weeks: weekCount,
    weeklyVolume_m: input.weeklyVolume_m,
    runningDays: input.runningDays,
  });
  const longCap_m = LONG_RUN_CAP_KM[input.raceDistance] * KM;

  const paceFor = (type: SessionType): readonly [number, number] | undefined => {
    const band = (centre: number, width: number) => [centre - width, centre + width] as const;
    switch (type) {
      case "easy":
      case "recovery":
      case "long":
        return [paces.easy_s_per_km[1], paces.easy_s_per_km[0]];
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
    const runDays = (RUN_DAYS[input.runningDays] ?? []).filter((d) => !raceWeek || d < LONG_DAY);
    // Race week keeps one short quality session early on, to stay sharp.
    const hard = intensity.hardSessions(
      week.phase,
      input.raceDistance,
      raceWeek ? Math.min(1, input.hardPerWeek) : input.hardPerWeek
    );
    const types = runDays.map((d): SessionType => {
      const slot = HARD_DAYS.indexOf(d as (typeof HARD_DAYS)[number]);
      const hardType = slot >= 0 ? hard[slot] : undefined;
      if (hardType) return hardType;
      return d === LONG_DAY ? "long" : "easy";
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
      ? longCap_m * GENERATOR.raceWeekRunShare
      : week.distance_m * GENERATOR.maxSessionShare;
    const caps = types.map((type) => (type === "long" ? Math.min(shareCap, longCap_m) : shareCap));
    const distances = roundKeepingTotal(allocate(week.distance_m, weights, caps));

    const session = (d: number, type: SessionType, distance_m: number): GeneratedSession => {
      const day = w * DAYS_PER_WEEK + d;
      const range = paceFor(type);
      const vars = range ? { pace: paceRange(range) } : {};
      return {
        date: addDays(startDate, day),
        day,
        type,
        distance_m,
        ...(range ? { pace_s_per_km: range } : {}),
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
    if (raceWeek) sessions.push(session(LONG_DAY, "race", raceDistance_m));
    return {
      phase: week.phase,
      distance_m: sum(sessions.filter((s) => s.type !== "race").map((s) => s.distance_m)),
      sessions,
    };
  });

  return {
    id: slugify(input.name),
    input,
    method: [structure.id, intensity.id, pace.id].join(", "),
    startDate,
    weeks,
  };
}

/** The plan reduced to what the safety rules check. */
export function planShape(plan: GeneratedPlan): PlanShape {
  return {
    race_distance: plan.input.raceDistance,
    weeks: plan.weeks.map((week): PlanWeek => {
      const runs = week.sessions.filter((s) => s.type !== "race");
      const hard = week.sessions.filter((s) => HARD_SESSION_TYPES.has(s.type));
      return {
        distance_m: week.distance_m,
        long_run_m: Math.max(0, ...runs.map((s) => s.distance_m)),
        hard_sessions: hard.length,
        hard_days: hard.map((s) => s.day),
      };
    }),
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

function paceRange([fast, slow]: readonly [number, number]): string {
  const fastest = formatPace(secondsPerKm(fast));
  // "4:30–4:36 /km": the unit once, after the range.
  return fast === slow
    ? fastest
    : `${fastest.replace(" /km", "")}–${formatPace(secondsPerKm(slow))}`;
}

function within(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
