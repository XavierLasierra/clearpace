import * as z from "zod/mini";
import type { PaceRange } from "../units/pace-range";
import { METRES_PER_KM } from "../units/units";

/**
 * A workout is a list of steps, some grouped in a repeat, as a watch runs it (D-024). Values
 * are SI like every other ClearPace field (D-013); a step without a length lasts until the lap
 * button is pressed.
 */
export const STEP_KINDS = ["warmup", "run", "recover", "rest", "cooldown"] as const;
export const MIN_REPEAT = 2;
export const MAX_REPEAT = 99;

const positive = z.number().check(z.positive());
const bothOrNeither = (a: number | undefined, b: number | undefined): boolean =>
  (a === undefined) === (b === undefined);
const ordered = (min: number | undefined, max: number | undefined): boolean =>
  min === undefined || max === undefined || min <= max;

export const stepSchema = z
  .object({
    kind: z.enum(STEP_KINDS),
    distance_m: z.optional(positive),
    duration_s: z.optional(positive),
    pace_min_s_per_km: z.optional(positive),
    pace_max_s_per_km: z.optional(positive),
    hr_min_bpm: z.optional(z.int().check(z.positive())),
    hr_max_bpm: z.optional(z.int().check(z.positive())),
    note: z.optional(z.string().check(z.minLength(1))),
  })
  .check(
    z.refine((s) => s.distance_m === undefined || s.duration_s === undefined, {
      error: "a step is a distance or a time, not both",
    }),
    z.refine(
      (s) =>
        bothOrNeither(s.pace_min_s_per_km, s.pace_max_s_per_km) &&
        ordered(s.pace_min_s_per_km, s.pace_max_s_per_km),
      { error: "a pace target needs a min no slower than its max" }
    ),
    z.refine(
      (s) => bothOrNeither(s.hr_min_bpm, s.hr_max_bpm) && ordered(s.hr_min_bpm, s.hr_max_bpm),
      { error: "a heart rate target needs a min no higher than its max" }
    ),
    z.refine((s) => s.pace_min_s_per_km === undefined || s.hr_min_bpm === undefined, {
      error: "a step targets pace or heart rate, not both",
    })
  );

export const repeatSchema = z.object({
  repeat: z.int().check(z.minimum(MIN_REPEAT), z.maximum(MAX_REPEAT)),
  steps: z.array(stepSchema).check(z.minLength(1)),
});

export const stepsSchema = z.array(z.union([stepSchema, repeatSchema])).check(z.minLength(1));

export type Step = z.infer<typeof stepSchema>;
export type StepKind = Step["kind"];
export type Repeat = z.infer<typeof repeatSchema>;
export type WorkoutItem = Step | Repeat;

export const isRepeat = (item: WorkoutItem): item is Repeat => "repeat" in item;

/** Every step in the order a watch runs them, repeats written out. */
export function expandSteps(items: readonly WorkoutItem[]): Step[] {
  return items.flatMap((item) =>
    isRepeat(item) ? Array.from({ length: item.repeat }, () => item.steps).flat() : [item]
  );
}

/** The pace a step is meant to be run at, or the fallback for steps without a pace target. */
export function stepPace(step: Step, fallback: PaceRange): number {
  const [fast, slow] =
    step.pace_min_s_per_km !== undefined && step.pace_max_s_per_km !== undefined
      ? [step.pace_min_s_per_km, step.pace_max_s_per_km]
      : fallback;
  return (fast + slow) / 2;
}

export interface WorkoutTotals {
  readonly distance_m: number;
  readonly duration_s: number;
  /** True when a step lasts until the lap button, so neither total is the whole workout. */
  readonly open: boolean;
}

/**
 * Distance and time of the whole workout. A step with only one of them gets the other from its
 * pace, so the totals are estimates unless every step sets that measure.
 */
export function workoutTotals(items: readonly WorkoutItem[], fallback: PaceRange): WorkoutTotals {
  let distance_m = 0;
  let duration_s = 0;
  let open = false;
  for (const step of expandSteps(items)) {
    const pace = stepPace(step, fallback);
    if (step.distance_m !== undefined) {
      distance_m += step.distance_m;
      duration_s += (step.distance_m / METRES_PER_KM) * pace;
    } else if (step.duration_s !== undefined) {
      duration_s += step.duration_s;
      if (step.kind !== "rest") distance_m += (step.duration_s / pace) * METRES_PER_KM;
    } else {
      open = true;
    }
  }
  return { distance_m, duration_s, open };
}

export interface WorkoutBar {
  readonly kind: StepKind;
  /** Share of the workout's time, 0 to 1: the bar's width. */
  readonly share: number;
  /** Speed relative to the fastest step, 0 to 1: the bar's height. */
  readonly height: number;
}

/** How fast a step without a pace target is drawn, as a share of the easy pace's speed. */
const UNTARGETED_SPEED: Record<StepKind, number> = {
  warmup: 1,
  run: 1,
  recover: 0.85,
  rest: 0.15,
  cooldown: 1,
};
/** Time drawn for a lap-button step, so it still shows. */
const OPEN_STEP_S = 60;

/** One bar per step, as wide as its time and as tall as its speed: the workout's shape. */
export function workoutBars(items: readonly WorkoutItem[], easy: PaceRange): WorkoutBar[] {
  const easySpeed = METRES_PER_KM / stepPace({ kind: "run" }, easy);
  const steps = expandSteps(items).map((step) => {
    const targeted = step.pace_min_s_per_km !== undefined;
    const speed = targeted
      ? METRES_PER_KM / stepPace(step, easy)
      : easySpeed * UNTARGETED_SPEED[step.kind];
    const time =
      step.duration_s ??
      (step.distance_m === undefined
        ? OPEN_STEP_S
        : (step.distance_m / METRES_PER_KM) * stepPace(step, easy));
    return { kind: step.kind, time, speed };
  });
  const total = steps.reduce((sum, s) => sum + s.time, 0);
  const fastest = Math.max(...steps.map((s) => s.speed));
  return steps.map((s) => ({ kind: s.kind, share: s.time / total, height: s.speed / fastest }));
}
