import type { PaceRange } from "../units/pace-range";
import type { SessionNote } from "../vault/schema";
import type { Step, WorkoutItem } from "./workout";

type SessionType = SessionNote["type"];

/**
 * The steps the generator writes for a session (D-024): a warm-up, the work and a cool-down for
 * quality sessions, one steady step for the rest. The steps always add up to the session's
 * distance, so the plan's weekly volume stays what the rules checked.
 */

const ROUND_TO_M = 100;
const WARMUP = { share: 0.2, max_m: 2000 } as const;
const COOLDOWN = { share: 0.15, max_m: 1500 } as const;
/** Repeated work and the jog after it, per session type; fewer than two sets run as one block. */
const SETS: Partial<Record<SessionType, { work_m: number; recover_m: number }>> = {
  intervals: { work_m: 1000, recover_m: 400 },
  repetition: { work_m: 400, recover_m: 400 },
  fartlek: { work_m: 500, recover_m: 500 },
};
const MIN_SETS = 2;
/** Run at one effort throughout: no warm-up or cool-down steps. */
const CONTINUOUS: ReadonlySet<SessionType> = new Set([
  "easy",
  "recovery",
  "long",
  "steady",
  "race",
]);

/** Undefined for strength, which has no running steps. */
export function stepsFor(
  type: SessionType,
  distance_m: number,
  pace: PaceRange | undefined,
  easy: PaceRange
): WorkoutItem[] | undefined {
  if (type === "strength" || distance_m <= 0) return undefined;
  const work = (m: number): Step => ({ kind: "run", distance_m: m, ...target(pace) });
  if (CONTINUOUS.has(type)) return [work(distance_m)];

  const warm = Math.min(WARMUP.max_m, roundDown(distance_m * WARMUP.share));
  const cool = Math.min(COOLDOWN.max_m, roundDown(distance_m * COOLDOWN.share));
  const main = distance_m - warm - cool;
  if (warm === 0 || cool === 0 || main <= 0) return [work(distance_m)];

  const set = SETS[type];
  const sets = set ? Math.floor(main / (set.work_m + set.recover_m)) : 0;
  const body: WorkoutItem[] =
    set && sets >= MIN_SETS
      ? [
          {
            repeat: sets,
            steps: [work(set.work_m), { kind: "recover", distance_m: set.recover_m }],
          },
        ]
      : [work(main)];
  // Whatever the sets leave over is jogged in the cool-down.
  const leftover = set && sets >= MIN_SETS ? main - sets * (set.work_m + set.recover_m) : 0;
  return [
    { kind: "warmup", distance_m: warm, ...target(easy) },
    ...body,
    { kind: "cooldown", distance_m: cool + leftover, ...target(easy) },
  ];
}

function target(
  pace: PaceRange | undefined
): Pick<Step, "pace_min_s_per_km" | "pace_max_s_per_km"> {
  return pace
    ? { pace_min_s_per_km: Math.round(pace[0]), pace_max_s_per_km: Math.round(pace[1]) }
    : {};
}

const roundDown = (m: number): number => Math.floor(m / ROUND_TO_M) * ROUND_TO_M;
