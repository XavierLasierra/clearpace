import { SECONDS_PER_HOUR, SECONDS_PER_MINUTE } from "../units/units";
import type { PlanNote, ActivityNote } from "../vault/schema";
import { type Explained, THRESHOLD_SHARE, vdotFromRace, vo2Cost } from "./vdot";

/** What the runner told ClearPace; any field may be missing. */
export interface RunnerProfile {
  readonly hr_rest_bpm?: number;
  readonly hr_threshold_bpm?: number;
  readonly vdot?: number;
}

/** Race distances in metres. */
export const RACE_DISTANCE_M: Readonly<Record<PlanNote["race_distance"], number>> = {
  "5k": 5000,
  "10k": 10_000,
  half: 21_097.5,
  marathon: 42_195,
};

/** A profile from settings; a race that gives no VDOT is left out rather than failing. */
export function runnerProfile(input: {
  readonly hr_rest_bpm?: number;
  readonly hr_threshold_bpm?: number;
  readonly race?: { readonly distance: PlanNote["race_distance"]; readonly time_s: number };
}): RunnerProfile {
  const { race } = input;
  let vdot: number | undefined;
  if (race) {
    try {
      vdot = vdotFromRace(RACE_DISTANCE_M[race.distance], race.time_s).value;
    } catch {
      vdot = undefined;
    }
  }
  return {
    ...(input.hr_rest_bpm ? { hr_rest_bpm: input.hr_rest_bpm } : {}),
    ...(input.hr_threshold_bpm ? { hr_threshold_bpm: input.hr_threshold_bpm } : {}),
    ...(vdot === undefined ? {} : { vdot }),
  };
}

/** One hour at threshold scores this much (the Training Stress Score scale). */
const LOAD_PER_THRESHOLD_HOUR = 100;
const ONE_DECIMAL = 10;
const TWO_DECIMALS = 100;

type LoadInput = Pick<ActivityNote, "duration_s" | "distance_m" | "hr_avg_bpm">;

/**
 * Training load of one run (D-016): hours × IF² × 100. IF comes from heart-rate reserve when
 * the run has an average heart rate and the profile has resting and threshold heart rate,
 * otherwise from the oxygen cost of the average pace against threshold pace (VDOT). Undefined
 * when neither is possible.
 */
export function activityLoad(
  activity: LoadInput,
  profile: RunnerProfile
): Explained<number> | undefined {
  const hours = activity.duration_s / SECONDS_PER_HOUR;
  if (!Number.isFinite(hours) || hours <= 0) return undefined;

  const { hr_rest_bpm: rest, hr_threshold_bpm: threshold } = profile;
  if (
    activity.hr_avg_bpm !== undefined &&
    Number.isFinite(activity.hr_avg_bpm) &&
    rest &&
    threshold &&
    threshold > rest
  ) {
    const intensity = Math.max(0, (activity.hr_avg_bpm - rest) / (threshold - rest));
    return {
      value: score(hours, intensity),
      explain: {
        key: "load.explain.hr",
        vars: {
          intensity: roundTo(intensity, TWO_DECIMALS),
          hr: activity.hr_avg_bpm,
          rest,
          threshold,
        },
      },
    };
  }

  const { vdot } = profile;
  if (vdot && vdot > 0 && activity.distance_m > 0) {
    const speed = activity.distance_m / (activity.duration_s / SECONDS_PER_MINUTE);
    if (!Number.isFinite(speed) || speed <= 0) return undefined;
    // At threshold pace the oxygen cost is THRESHOLD_SHARE × VDOT by definition.
    const intensity = Math.max(0, vo2Cost(speed) / (THRESHOLD_SHARE * vdot));
    return {
      value: score(hours, intensity),
      explain: {
        key: "load.explain.pace",
        vars: { intensity: roundTo(intensity, TWO_DECIMALS), vdot: round(vdot) },
      },
    };
  }
  return undefined;
}

function score(hours: number, intensity: number): number {
  return round(hours * intensity ** 2 * LOAD_PER_THRESHOLD_HOUR);
}

function round(value: number): number {
  return roundTo(value, ONE_DECIMAL);
}

function roundTo(value: number, factor: number): number {
  return Math.round(value * factor) / factor;
}
