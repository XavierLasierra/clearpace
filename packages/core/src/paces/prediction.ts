import type { PlanNote } from "../vault/schema";
import { RACE_DISTANCE_M } from "./load";
import { predictRaceTime, vdotFromRace } from "./vdot";

/** The recent race in the runner's profile. */
export interface ProfileRace {
  readonly distance: PlanNote["race_distance"];
  readonly time_s: number;
  /** YYYY-MM-DD, when the runner entered it. */
  readonly date?: string;
}

export interface RacePrediction {
  readonly time_s: number;
  /** The race it comes from. */
  readonly from: ProfileRace;
  /** True when a shorter race predicts a marathon, which is often too fast; see docs/plan-rules.md. */
  readonly optimistic: boolean;
}

/** The race time today's fitness score gives; undefined without a race that gives a score. */
export function racePrediction(
  race: ProfileRace | undefined,
  distance: PlanNote["race_distance"]
): RacePrediction | undefined {
  if (race === undefined) return undefined;
  try {
    const vdot = vdotFromRace(RACE_DISTANCE_M[race.distance], race.time_s).value;
    return {
      time_s: predictRaceTime(vdot, RACE_DISTANCE_M[distance]).value,
      from: race,
      optimistic: distance === "marathon" && race.distance !== "marathon",
    };
  } catch {
    return undefined; // A mistyped time that is no running pace.
  }
}
