import { addDays } from "../tracking/dates";
import { type ActivityNote, isRun, type PlanNote } from "../vault/schema";
import { RACE_DISTANCE_M } from "./load";
import { vdotFromRace } from "./vdot";

type RaceDistance = PlanNote["race_distance"];

/** What a runner's own runs say about them; a value they give no sign of is missing. */
export interface ProfileEstimate {
  readonly hr_max_bpm?: number;
  readonly hr_threshold_bpm?: number;
  readonly race?: {
    readonly distance: RaceDistance;
    readonly time_s: number;
    readonly date: string;
  };
}

/** Older runs say little about the runner's current shape. */
const LOOKBACK_DAYS = 120;
/** Fewer runs than this give no idea of the runner's usual pace. */
const MIN_RUNS = 5;
/** GPS measures a race a little long or short. */
const DISTANCE_TOLERANCE = 0.03;
/** A race effort averages at least this share of the highest heart rate seen in the runs… */
const RACE_HR_SHARE = 0.88;
/** …at no more than this share of the usual seconds per kilometre. */
const RACE_PACE_SHARE = 0.9;
/** Average heart rate in a 30-minute time trial, close to threshold, as a share of maximum. */
const THRESHOLD_HR_SHARE = 0.9;
/** Races run above threshold, so threshold heart rate is no higher than their average. */
const ABOVE_THRESHOLD: ReadonlySet<RaceDistance> = new Set(["5k", "10k"]);

/**
 * Fills in what the runner has not told ClearPace. The race is the best clearly hard run at a
 * race distance. Threshold heart rate needs one too, or a maximum the runner gave: after easy
 * runs alone, the highest heart rate seen is far below the real maximum. Resting heart rate
 * never shows in a run.
 */
export function estimateProfile(
  activities: readonly ActivityNote[],
  today: string,
  knownMax_bpm?: number
): ProfileEstimate {
  const since = addDays(today, -LOOKBACK_DAYS);
  const runs = activities.filter((a) => isRun(a) && a.date >= since && a.date <= today);
  const seen = runs.flatMap((r) => (r.hr_max_bpm === undefined ? [] : [r.hr_max_bpm]));
  const highest = seen.length > 0 ? Math.max(...seen) : undefined;
  const max = knownMax_bpm ?? highest;
  const best = highest === undefined ? undefined : bestRace(runs, highest);
  const ceiling = best && ABOVE_THRESHOLD.has(best.race.distance) ? best.hr_avg_bpm : Infinity;
  const threshold =
    max !== undefined && (best || knownMax_bpm !== undefined)
      ? Math.min(Math.round(max * THRESHOLD_HR_SHARE), ceiling)
      : undefined;
  return {
    ...(max === undefined ? {} : { hr_max_bpm: max }),
    ...(threshold === undefined ? {} : { hr_threshold_bpm: threshold }),
    ...(best ? { race: best.race } : {}),
  };
}

interface RaceEffort {
  readonly vdot: number;
  readonly hr_avg_bpm: number;
  readonly race: NonNullable<ProfileEstimate["race"]>;
}

function bestRace(runs: readonly ActivityNote[], highest_bpm: number): RaceEffort | undefined {
  const paces = runs
    .flatMap((r) => (r.pace_s_per_km === undefined ? [] : [r.pace_s_per_km]))
    .sort((a, b) => a - b);
  const usual = paces[Math.floor(paces.length / 2)];
  if (usual === undefined || paces.length < MIN_RUNS) return undefined;

  let best: RaceEffort | undefined;
  for (const run of runs) {
    const distance = raceDistanceOf(run.distance_m);
    if (
      !distance ||
      run.pace_s_per_km === undefined ||
      run.pace_s_per_km > usual * RACE_PACE_SHARE ||
      run.hr_avg_bpm === undefined ||
      run.hr_avg_bpm < highest_bpm * RACE_HR_SHARE
    ) {
      continue;
    }
    const metres = RACE_DISTANCE_M[distance];
    const time_s = Math.round((run.duration_s * metres) / run.distance_m);
    const vdot = vdotOf(metres, time_s);
    if (vdot !== undefined && (!best || vdot > best.vdot)) {
      best = { vdot, hr_avg_bpm: run.hr_avg_bpm, race: { distance, time_s, date: run.date } };
    }
  }
  return best;
}

function raceDistanceOf(distance_m: number): RaceDistance | undefined {
  return (Object.keys(RACE_DISTANCE_M) as RaceDistance[]).find(
    (d) => Math.abs(distance_m / RACE_DISTANCE_M[d] - 1) <= DISTANCE_TOLERANCE
  );
}

function vdotOf(distance_m: number, time_s: number): number | undefined {
  try {
    return vdotFromRace(distance_m, time_s).value;
  } catch {
    return undefined;
  }
}
