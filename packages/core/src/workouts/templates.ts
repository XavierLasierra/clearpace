import type { PaceRange } from "../units/pace-range";
import { METRES_PER_KM, SECONDS_PER_MINUTE } from "../units/units";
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
/**
 * Repeated work and the jog after it, per session type; fewer than two sets run as one block.
 * With several work lengths, the longest that fits in MAX_REPEAT_MIN is used.
 */
const SETS: Partial<Record<SessionType, { work_m: readonly number[]; recover_m: number }>> = {
  intervals: { work_m: [1000, 800, 600], recover_m: 400 },
  repetition: { work_m: [400], recover_m: 400 },
  fartlek: { work_m: [500], recover_m: 500 },
};
const MAX_REPEAT_MIN = 5;
/** Most minutes of fast running in one session; the rest of its distance is run easy. */
export const MAX_WORK_MIN: Partial<Record<SessionType, number>> = {
  tempo: 75,
  threshold: 40,
  intervals: 30,
  repetition: 20,
  fartlek: 25,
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

  // Fartlek has no pace, so its time is estimated at easy pace.
  const [fast, slow] = pace ?? easy;
  const distanceIn = (minutes: number) =>
    ((minutes * SECONDS_PER_MINUTE) / ((fast + slow) / 2)) * METRES_PER_KM;
  const maxWork_m = distanceIn(MAX_WORK_MIN[type] ?? Number.POSITIVE_INFINITY);

  const set = SETS[type];
  const repeat_m = set?.work_m.find((m) => m <= distanceIn(MAX_REPEAT_MIN)) ?? set?.work_m.at(-1);
  let body: WorkoutItem = work(Math.min(main, roundDown(maxWork_m)));
  let body_m = body.distance_m ?? 0;
  if (set && repeat_m !== undefined) {
    const set_m = repeat_m + set.recover_m;
    const sets = Math.floor(Math.min(main / set_m, maxWork_m / repeat_m));
    if (sets >= MIN_SETS) {
      body = {
        repeat: sets,
        steps: [work(repeat_m), { kind: "recover", distance_m: set.recover_m }],
      };
      body_m = sets * set_m;
    }
  }
  // What the work leaves over is run easy, half before it and half after.
  const extra = main - body_m;
  const before = roundDown(extra / 2);
  return [
    { kind: "warmup", distance_m: warm + before, ...target(easy) },
    body,
    { kind: "cooldown", distance_m: cool + extra - before, ...target(easy) },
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
