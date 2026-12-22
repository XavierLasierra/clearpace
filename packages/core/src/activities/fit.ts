import FitParser from "fit-file-parser";
import {
  type ActivitySummary,
  hash53,
  type LapSummary,
  localTime,
  runtimeOffset,
} from "./activity";
import { type ActivityStreams, activityStreams } from "./streams";

const MS_PER_MINUTE = 60_000;
const RUNNING = "running";
const TRAINING = "training";
const STRENGTH = "strength_training";
const BAROMETER = "barometer";

const positive = (value: number | undefined): number | undefined =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined;

const finiteOr0 = (value: number | undefined): number =>
  value !== undefined && Number.isFinite(value) && value >= 0 ? value : 0;

/** Copies into a standalone ArrayBuffer, as the parser expects. */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Reads the first session of a FIT activity file. Throws when the file is not a readable
 * FIT activity.
 */
export async function parseFitActivity(bytes: Uint8Array): Promise<ActivitySummary> {
  return summaryOf(await readFit(bytes), bytes);
}

/**
 * The summary and the per-second streams of a FIT activity, from one parse. Streams are
 * undefined when the file has no records with a distance (some exports keep laps only).
 */
export async function parseFitDetail(
  bytes: Uint8Array
): Promise<{ activity: ActivitySummary; streams?: ActivityStreams }> {
  const fit = await readFit(bytes);
  const activity = summaryOf(fit, bytes);
  const streams = activityStreams(fit.records ?? []);
  if (!streams) return { activity };
  const barometer = barometerOf(fit);
  return { activity, streams: { ...streams, ...(barometer ? { barometer } : {}) } };
}

type ParsedFit = Awaited<ReturnType<FitParser["parseAsync"]>>;

const readFit = (bytes: Uint8Array): Promise<ParsedFit> =>
  new FitParser({ force: true, mode: "list" }).parseAsync(toArrayBuffer(bytes));

function barometerOf(fit: ParsedFit): ActivityStreams["barometer"] {
  const listed = (fit.device_infos ?? []).some((d) => String(d.device_type) === BAROMETER);
  if (!listed) return undefined;
  const ascent = fit.sessions?.[0]?.total_ascent;
  return ascent !== undefined && Number.isFinite(ascent) ? { ascent_m: ascent } : {};
}

function summaryOf(fit: ParsedFit, bytes: Uint8Array): ActivitySummary {
  const session = fit.sessions?.[0];
  const startDate = session?.start_time;
  if (!session || !(startDate instanceof Date) || Number.isNaN(startDate.getTime())) {
    throw new Error("not a FIT activity (no session with a start time)");
  }
  const startMs = startDate.getTime();

  // The activity message carries the device's local clock; use it for the offset when present.
  const activity = fit.activity as { timestamp?: Date; local_timestamp?: Date } | undefined;
  const offsetMinutes =
    activity?.timestamp instanceof Date && activity.local_timestamp instanceof Date
      ? Math.round(
          (activity.local_timestamp.getTime() - activity.timestamp.getTime()) / MS_PER_MINUTE
        )
      : runtimeOffset(startMs);

  const laps: LapSummary[] = (fit.laps ?? []).map((lap) => {
    const hr = positive(lap.avg_heart_rate);
    return {
      distance_m: finiteOr0(lap.total_distance),
      duration_s: finiteOr0(lap.total_timer_time ?? lap.total_elapsed_time),
      ...(hr === undefined ? {} : { hr_avg_bpm: Math.round(hr) }),
    };
  });

  const fileId = fit.file_ids?.[0];
  const created = fileId?.time_created;
  const sourceId =
    fileId?.serial_number !== undefined && created instanceof Date
      ? `fit-${fileId.serial_number}-${Math.round(created.getTime() / 1000)}`
      : `fit-${hash53(bytes)}`;

  const sport = String(session.sport ?? "unknown");
  const strength = sport === TRAINING && String(session.sub_sport) === STRENGTH;
  const hrAvg = positive(session.avg_heart_rate);
  const hrMax = positive(session.max_heart_rate);
  return {
    type: sport === RUNNING ? "run" : strength ? "strength" : undefined,
    sport,
    ...localTime(startMs, offsetMinutes),
    distance_m: strength ? 0 : finiteOr0(session.total_distance),
    duration_s: finiteOr0(session.total_timer_time ?? session.total_elapsed_time),
    ...(hrAvg === undefined ? {} : { hr_avg_bpm: Math.round(hrAvg) }),
    ...(hrMax === undefined ? {} : { hr_max_bpm: Math.round(hrMax) }),
    // A strength watch records sets as laps; they are not distances to show.
    laps: strength ? [] : laps,
    sourceId,
    origin: "fit",
  };
}
