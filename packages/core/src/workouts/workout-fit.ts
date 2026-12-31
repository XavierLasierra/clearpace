import { strToU8 } from "fflate";
import { FitBaseType, FitEncoder, type FitEncoderField } from "fit-file-parser/encoder";
import { METRES_PER_KM } from "../units/units";
import { isRepeat, type Step, type StepKind, type WorkoutItem } from "./workout";

/** A session as the watch's calendar knows it. */
export interface ScheduledWorkout {
  /** Stable text for the session: the same id and date always give the same file identity. */
  readonly id: string;
  /** YYYY-MM-DD the session is planned for. */
  readonly date: string;
}

/** What a FIT workout file holds. */
export interface FitWorkout extends ScheduledWorkout {
  readonly name: string;
  readonly steps: readonly WorkoutItem[];
}

// Message, field and enum numbers are from the FIT profile.
const MESSAGE = { file_id: 0, workout: 26, workout_step: 27, schedule: 28 } as const;
const FILE_TYPE = { workout: 5, schedules: 7 } as const;
const MANUFACTURER_DEVELOPMENT = 255;
const PRODUCT = 0;
const SCHEDULE_TYPE_WORKOUT = 0;
const SPORT_RUNNING = 1;
const CAPABILITY_TCX = 32;
const DURATION = { time: 0, distance: 1, open: 5, repeat: 6 } as const;
const TARGET = { speed: 0, heart_rate: 1, open: 2 } as const;
const INTENSITY: Record<StepKind, number> = {
  run: 0,
  rest: 1,
  warmup: 2,
  cooldown: 3,
  recover: 4,
};
/** Garmin schedules workouts at noon, so no time zone moves them to another day. */
const NOON_S = 12 * 60 * 60;
const MS_PER_SECOND = 1000;
const CM_PER_METRE = 100;
const MM_PER_METRE = 1000;
/** FIT stores beats per minute above 100, because 0 to 100 means a share of the maximum. */
const BPM_OFFSET = 100;
/** A FIT field holds at most 255 bytes, the closing NUL included. */
const MAX_TEXT_BYTES = 254;

const field =
  (baseType: FitBaseType, size: number) =>
  (number: number, value: number): FitEncoderField => ({ number, size, baseType, value });
const enumField = field(FitBaseType.Enum, 1);
const uint16 = field(FitBaseType.Uint16, 2);
const uint32 = field(FitBaseType.Uint32, 4);
const uint32z = field(FitBaseType.Uint32z, 4);

function text(number: number, value: string): FitEncoderField {
  const bytes = FitEncoder.string(truncateUtf8(value, MAX_TEXT_BYTES));
  return { number, size: bytes.byteLength, baseType: FitBaseType.String, value: bytes };
}

/** Cuts between characters, so an accent or emoji is never split. */
function truncateUtf8(value: string, maxBytes: number): string {
  let result = "";
  let size = 0;
  for (const char of value) {
    size += strToU8(char).byteLength;
    if (size > maxBytes) break;
    result += char;
  }
  return result;
}

/** FNV-1a: tells apart the few workouts of a plan. Not for security. */
export function hash32(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (const byte of bytes) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }
  return hash;
}

/** The number a watch knows a session by; never 0, which FIT reads as missing. */
export const serialFrom = (id: string): number => hash32(strToU8(id)) || 1;

/** Midnight of the date, in FIT seconds. */
const createdAt = (date: string): number =>
  FitEncoder.toFitTimestamp(new Date(`${date}T00:00:00Z`));

const fileId = (type: number, { id, date }: ScheduledWorkout): FitEncoderField[] => [
  enumField(0, type),
  uint16(1, MANUFACTURER_DEVELOPMENT),
  uint16(2, PRODUCT),
  uint32z(3, serialFrom(id)),
  uint32(4, createdAt(date)),
];

/** A structured running workout as a FIT file, the format watches import. */
export function encodeWorkoutFit({ name, id, date, steps }: FitWorkout): Uint8Array {
  const messages = steps.reduce<FitEncoderField[][]>((all, item) => {
    const first = all.length;
    if (!isRepeat(item)) return [...all, stepFields(item, first)];
    const inner = item.steps.map((step, i) => stepFields(step, first + i));
    return [...all, ...inner, repeatFields(first + inner.length, first, item.repeat)];
  }, []);

  const encoder = new FitEncoder();
  encoder.writeMessage(MESSAGE.file_id, fileId(FILE_TYPE.workout, { id, date }));
  encoder.writeMessage(MESSAGE.workout, [
    enumField(4, SPORT_RUNNING),
    uint32z(5, CAPABILITY_TCX),
    uint16(6, messages.length),
    text(8, name),
  ]);
  for (const fields of messages) encoder.writeMessage(MESSAGE.workout_step, fields);
  return encoder.close();
}

/**
 * The watch's training calendar: which workout file to run on which day. A watch keeps one
 * calendar and replaces it whole, so this lists every session at once.
 */
export function encodeScheduleFit(
  workouts: readonly ScheduledWorkout[],
  today: string
): Uint8Array {
  const encoder = new FitEncoder();
  encoder.writeMessage(
    MESSAGE.file_id,
    fileId(FILE_TYPE.schedules, { id: "clearpace-schedule", date: today })
  );
  for (const { id, date } of workouts) {
    encoder.writeMessage(MESSAGE.schedule, [
      uint16(0, MANUFACTURER_DEVELOPMENT),
      uint16(1, PRODUCT),
      uint32z(2, serialFrom(id)),
      uint32(3, createdAt(date)),
      enumField(4, 0),
      enumField(5, SCHEDULE_TYPE_WORKOUT),
      uint32(6, createdAt(date) + NOON_S),
    ]);
  }
  return encoder.close();
}

function stepFields(step: Step, index: number): FitEncoderField[] {
  const [durationType, duration] = durationOf(step);
  const [targetType, low, high] = targetOf(step);
  return [
    uint16(254, index),
    enumField(1, durationType),
    uint32(2, duration),
    enumField(3, targetType),
    uint32(4, 0),
    uint32(5, low),
    uint32(6, high),
    enumField(7, INTENSITY[step.kind]),
    ...(step.note === undefined ? [] : [text(8, step.note)]),
  ];
}

/** "Go back to step `first` until it has run `times` times". */
const repeatFields = (index: number, first: number, times: number): FitEncoderField[] => [
  uint16(254, index),
  enumField(1, DURATION.repeat),
  uint32(2, first),
  enumField(3, TARGET.open),
  uint32(4, times),
];

function durationOf(step: Step): readonly [type: number, value: number] {
  if (step.distance_m !== undefined) {
    return [DURATION.distance, Math.round(step.distance_m * CM_PER_METRE)];
  }
  if (step.duration_s !== undefined) {
    return [DURATION.time, Math.round(step.duration_s * MS_PER_SECOND)];
  }
  return [DURATION.open, 0];
}

function targetOf(step: Step): readonly [type: number, low: number, high: number] {
  const { pace_min_s_per_km: fast, pace_max_s_per_km: slow, hr_min_bpm, hr_max_bpm } = step;
  if (fast !== undefined && slow !== undefined) {
    return [TARGET.speed, speed(slow), speed(fast)];
  }
  if (hr_min_bpm !== undefined && hr_max_bpm !== undefined) {
    return [TARGET.heart_rate, hr_min_bpm + BPM_OFFSET, hr_max_bpm + BPM_OFFSET];
  }
  return [TARGET.open, 0, 0];
}

/** Seconds per km as millimetres per second. */
const speed = (pace: number): number => Math.round((METRES_PER_KM / pace) * MM_PER_METRE);
