import type { MessageKey } from "../i18n/translator";
import type { Explanation } from "../paces/vdot";
import { RACE_DISTANCE_M } from "../paces/load";
import { formatPaceRange, type PaceRange } from "../units/pace-range";
import { addDays, DAYS_PER_WEEK } from "../tracking/dates";
import { formatKm, METRES_PER_KM, metres, SECONDS_PER_MINUTE } from "../units/units";
import { slugify } from "../vault/paths";
import { stepsFor } from "../workouts/templates";
import type { WorkoutItem } from "../workouts/workout";
import type { SessionSlot } from "../vault/schema";
import {
  builtInMethods,
  HARD_SESSION_TYPES,
  type IntensityModel,
  type MethodRegistry,
  type PaceModel,
  type Phase,
  type RaceDistance,
  type SessionType,
  type WeekOutline,
} from "./methods";
import type { PlanShape, PlanWeek } from "./rules";
import {
  patternCounts,
  planDay,
  RACE_DAY,
  sortWeekdays,
  type Weekday,
  type WeekPattern,
  weekdayOf,
} from "./week-pattern";
import { sum } from "../numbers";
import {
  type PlanInput,
  planInputIssues,
  weeksUntil,
  countsOf,
  patternOf,
  maxWeeklyVolume_m,
  runCaps,
  type RunCaps,
  GENERATOR,
  maxShare,
} from "./plan-input";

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

/**
 * A deterministic plan from the input: the structure sets each week's phase and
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
  const counts = countsOf(input);
  const pattern = patternOf(input);
  const outline = structure.weeks({
    raceDistance: input.raceDistance,
    weeks: weekCount,
    weeklyVolume_m: input.weeklyVolume_m,
    maxWeekly_m: maxWeeklyVolume_m(input, registry),
    ...(input.fullWeeks === undefined ? {} : { fullWeeks: input.fullWeeks }),
  });
  const context: PlanContext = {
    raceDistance: input.raceDistance,
    startDate: addDays(input.raceDate, -weekCount * DAYS_PER_WEEK + 1),
    ...counts,
    days: patternDays(pattern, weekdayOf(input.raceDate)),
    intensity,
    paces: targetPaces(pace, input),
    caps: runCaps(input, registry),
  };

  return {
    id: slugify(input.name),
    input,
    method: [
      structure.id,
      intensity.id,
      pace.id,
      ...(counts.strengthPerWeek > 0 ? [STRENGTH_METHOD] : []),
    ].join(", "),
    startDate: context.startDate,
    week: {
      run: sortWeekdays(pattern.run),
      long: pattern.long,
      hard: sortWeekdays(pattern.hard),
      strength: sortWeekdays(pattern.strength),
    },
    weeks: outline.map((week, w) =>
      planWeek(context, { ...week, firstDay: w * DAYS_PER_WEEK, isRace: w === outline.length - 1 })
    ),
  };
}

/** What every week of one plan shares. */
interface PlanContext extends ReturnType<typeof patternCounts> {
  readonly raceDistance: RaceDistance;
  readonly startDate: string;
  readonly days: PatternDays;
  readonly intensity: IntensityModel;
  readonly paces: TargetPaces;
  readonly caps: RunCaps;
}

/** The runner's weekdays as days of the plan week (0-6, the race's weekday last), in order. */
interface PatternDays {
  readonly run: readonly number[];
  readonly long: number;
  readonly hard: readonly number[];
  readonly strength: readonly number[];
}

/** Target pace per session type; none for sessions run by feel. */
type TargetPaces = Readonly<Partial<Record<SessionType, PaceRange>>> & {
  readonly easy: PaceRange;
};

interface WeekToPlan extends WeekOutline {
  /** 0-based day from the plan's first day. */
  readonly firstDay: number;
  readonly isRace: boolean;
}

interface PlannedRun {
  /** Day of the week, 0-6. */
  readonly day: number;
  readonly type: SessionType;
  readonly distance_m: number;
}

function patternDays(pattern: WeekPattern, raceDay: Weekday): PatternDays {
  const days = (list: readonly Weekday[]) =>
    [...new Set(list)].map((d) => planDay(d, raceDay)).sort((a, b) => a - b);
  return {
    run: days(pattern.run),
    long: planDay(pattern.long, raceDay),
    hard: days(pattern.hard),
    strength: days(pattern.strength),
  };
}

function targetPaces(model: PaceModel, input: PlanInput): TargetPaces {
  const paces = model.paces(input.vdot);
  const raceDistance_m = RACE_DISTANCE_M[input.raceDistance];
  const race = model.raceTime_s(input.vdot, raceDistance_m) / (raceDistance_m / METRES_PER_KM);
  const band = (centre: number, width: number) => [centre - width, centre + width] as const;
  const easy: PaceRange = [paces.easy_s_per_km[1], paces.easy_s_per_km[0]];
  const marathon = band(paces.marathon_s_per_km, GENERATOR.tempoBand_s);
  return {
    easy,
    recovery: easy,
    long: easy,
    steady: marathon,
    tempo: marathon,
    threshold: band(paces.threshold_s_per_km, GENERATOR.paceBand_s),
    intervals: band(paces.interval_s_per_km, GENERATOR.paceBand_s),
    repetition: band(paces.repetition_s_per_km, GENERATOR.paceBand_s),
    race: [race, race],
  };
}

function planWeek(context: PlanContext, week: WeekToPlan): GeneratedWeek {
  const sessions = [
    ...weekRuns(context, week).map((run) => runSession(context, week, run)),
    ...strengthSessions(context, week),
  ];
  // Stable: on a day with a run and strength, the run comes first.
  sessions.sort((a, b) => a.day - b.day);
  const distance_m = sum(sessions.map((s) => s.distance_m));
  if (week.isRace) {
    const race: PlannedRun = {
      day: RACE_DAY,
      type: "race",
      distance_m: RACE_DISTANCE_M[context.raceDistance],
    };
    sessions.push(runSession(context, week, race));
  }
  return { phase: week.phase, distance_m, sessions };
}

/** The week's runs, without the race: a type for each running day and its share of the volume. */
function weekRuns(context: PlanContext, week: WeekToPlan): PlannedRun[] {
  const { days, caps, hardPerWeek, runningDays } = context;
  const runDays = runDaysOf(context, week);
  // Race week keeps one short quality session early on, to stay sharp.
  const hard = context.intensity.hardSessions(
    week.phase,
    context.raceDistance,
    week.isRace ? Math.min(1, hardPerWeek) : hardPerWeek
  );
  const types = runDays.map((day): SessionType => {
    const at = days.hard.indexOf(day);
    const hardType = at >= 0 ? hard[at] : undefined;
    if (hardType) return hardType;
    return day === days.long && !week.isRace ? "long" : "easy";
  });
  // The long-run rule skips race week; there, every run stays short instead.
  const shareCap = week.isRace
    ? caps.long * GENERATOR.raceWeekRunShare
    : week.distance_m * maxShare(runningDays);
  const distances = roundKeepingTotal(
    allocate(
      week.distance_m,
      types.map(runWeight),
      types.map((type) => Math.min(shareCap, type === "long" ? caps.long : caps.other))
    )
  );
  return runDays
    .map((day, i) => ({ day, type: types[i] ?? "easy", distance_m: distances[i] ?? 0 }))
    .filter((run) => run.distance_m > 0);
}

/** The week's running days; in race week the race takes its own. */
function runDaysOf({ days }: PlanContext, week: WeekToPlan): readonly number[] {
  return week.isRace ? days.run.filter((day) => day < RACE_DAY) : days.run;
}

function runWeight(type: SessionType): number {
  if (type === "long") return GENERATOR.weight.long;
  return type === "easy" ? GENERATOR.weight.easy : GENERATOR.weight.hard;
}

function runSession(
  { startDate, paces }: PlanContext,
  week: WeekToPlan,
  { day: weekDay, type, distance_m }: PlannedRun
): GeneratedSession {
  const day = week.firstDay + weekDay;
  const range = paces[type];
  const steps = stepsFor(type, distance_m, range, paces.easy);
  return {
    date: addDays(startDate, day),
    day,
    type,
    distance_m,
    ...(range ? { pace_s_per_km: range } : {}),
    ...(steps ? { steps } : {}),
    title: { key: TITLE[type], vars: { distance: formatKm(metres(distance_m)) } },
    why: [
      { key: WHY[type], vars: range ? { pace: formatPaceRange(range) } : {} },
      { key: PHASE_WHY[week.phase], vars: {} },
    ],
  };
}

function strengthSessions(context: PlanContext, week: WeekToPlan): GeneratedSession[] {
  const runDays = runDaysOf(context, week);
  const lengths = strengthMinutes(week.phase, week.isRace, context.strengthPerWeek);
  return context.days.strength.slice(0, lengths.length).map((weekDay, i) => {
    const day = week.firstDay + weekDay;
    const minutes = lengths[i] ?? STRENGTH_MIN.light;
    return {
      date: addDays(context.startDate, day),
      day,
      type: "strength",
      distance_m: 0,
      duration_s: minutes * SECONDS_PER_MINUTE,
      // After a run on the same day, hours apart, so the run gets fresh legs.
      ...(runDays.includes(weekDay) ? { slot: "afternoon" } : {}),
      title: { key: TITLE.strength, vars: { minutes } },
      why: [
        { key: minutes < STRENGTH_MIN.full ? "plan.why.strength-light" : WHY.strength, vars: {} },
        { key: PHASE_WHY[week.phase], vars: {} },
      ],
    };
  });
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
