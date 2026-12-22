import { METRES_PER_KM } from "../units/units";

/** A watch's per-second record, as fit-file-parser lists it (degrees, metres, m/s). */
export interface FitRecord {
  readonly timestamp?: Date;
  readonly distance?: number;
  readonly heart_rate?: number;
  readonly altitude?: number;
  readonly enhanced_altitude?: number;
  readonly position_lat?: number;
  readonly position_long?: number;
}

/** One stretch of the run, of about equal distance to the others. */
export interface StreamPoint {
  /** Distance at the end of the stretch, in metres. */
  readonly distance_m: number;
  /** Undefined while standing still. */
  readonly pace_s_per_km?: number;
  readonly hr_bpm?: number;
  readonly altitude_m?: number;
}

/**
 * A point of the route in metres east and north of the route's centre. It is a shape only:
 * the absolute position never leaves `activityStreams`.
 */
export interface RoutePoint {
  readonly distance_m: number;
  readonly east_m: number;
  readonly north_m: number;
}

export interface ActivityStreams {
  readonly points: readonly StreamPoint[];
  /** Seconds spent at each heart rate, whole bpm, from every record before downsampling. */
  readonly hrSeconds: ReadonlyMap<number, number>;
  readonly route?: readonly RoutePoint[];
  /** Set when the file names a barometer, with the climb the watch measured. */
  readonly barometer?: { readonly ascent_m?: number };
}

/** Charts get about this many points, whatever the run's length. */
export const STREAM_POINTS = 500;
/** Stretches are never shorter than this, so GPS noise does not show as pace spikes. */
const MIN_STRETCH_M = 10;
/** Pace is averaged over this many stretches either side. */
const PACE_SMOOTHING = 3;
/** A longer gap between records is a pause: neither its time nor its distance counts. */
const MAX_RECORD_GAP_S = 10;
/**
 * Watches on smart recording save a point only every few seconds, so some stretches hold none.
 * Values are read off the line between the points around them, unless those are further apart than
 * this: then the sensor dropped out, and the chart keeps the gap.
 */
const MAX_INTERPOLATED_GAP_S = 20;
/** Slower than this is standing still, not running. */
const STANDING_PACE_S_PER_KM = 20 * 60;
const MS_PER_S = 1000;
const METRES_PER_DEGREE = 111_320;
const HR_PLAUSIBLE = [30, 230] as const;

interface Sample {
  readonly t: number;
  readonly d: number;
  readonly hr?: number;
  readonly alt?: number;
  readonly lat?: number;
  readonly lon?: number;
}

interface Stretch {
  readonly end: number;
  moving_m: number;
  moving_s: number;
  readonly hr: number[];
  readonly alt: number[];
}

const newStretch = (end: number): Stretch => ({ end, moving_m: 0, moving_s: 0, hr: [], alt: [] });

const finite = (value: number | undefined): value is number =>
  value !== undefined && Number.isFinite(value);

function samplesOf(records: readonly FitRecord[]): Sample[] {
  const samples: Sample[] = [];
  for (const record of records) {
    if (!(record.timestamp instanceof Date) || !finite(record.distance)) continue;
    const alt = record.enhanced_altitude ?? record.altitude;
    const hr = record.heart_rate;
    const { position_lat: lat, position_long: lon } = record;
    samples.push({
      t: record.timestamp.getTime() / MS_PER_S,
      d: record.distance,
      ...(finite(hr) && hr >= HR_PLAUSIBLE[0] && hr <= HR_PLAUSIBLE[1] ? { hr } : {}),
      ...(finite(alt) ? { alt } : {}),
      ...(finite(lat) && finite(lon) && (lat !== 0 || lon !== 0) ? { lat, lon } : {}),
    });
  }
  return samples;
}

/**
 * Per-second records cut into about `STREAM_POINTS` stretches of equal distance, for charts
 * along the run. Undefined when the file has too few records with a distance.
 */
export function activityStreams(records: readonly FitRecord[]): ActivityStreams | undefined {
  const samples = samplesOf(records);
  const last = samples.at(-1);
  const first = samples[0];
  if (!first || !last || samples.length < 2 || last.d - first.d <= 0) return undefined;
  const stretch = Math.max((last.d - first.d) / STREAM_POINTS, MIN_STRETCH_M);

  const hrSeconds = new Map<number, number>();
  const stretches: Stretch[] = [];
  let current = newStretch(first.d + stretch);
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1];
    const sample = samples[i];
    if (!prev || !sample) continue;
    const dt = sample.t - prev.t;
    const dd = sample.d - prev.d;
    while (sample.d > current.end) {
      stretches.push(current);
      current = newStretch(current.end + stretch);
    }
    if (dt > 0 && dt <= MAX_RECORD_GAP_S && dd >= 0) {
      current.moving_m += dd;
      current.moving_s += dt;
      if (sample.hr !== undefined) {
        const bpm = Math.round(sample.hr);
        hrSeconds.set(bpm, (hrSeconds.get(bpm) ?? 0) + dt);
      }
    }
    if (sample.hr !== undefined) current.hr.push(sample.hr);
    if (sample.alt !== undefined) current.alt.push(sample.alt);
  }
  if (current.moving_s > 0 || current.hr.length > 0) stretches.push(current);

  const paces = stretches.map((_, i) => smoothedPace(stretches, i));
  const hrBetween = interpolator(samples, (s) => s.hr);
  const altBetween = interpolator(samples, (s) => s.alt);
  const points = stretches.map((s, i): StreamPoint => {
    const pace = paces[i];
    const middle = s.end - stretch / 2;
    const hr = s.hr.length > 0 ? mean(s.hr) : hrBetween(middle);
    const alt = s.alt.length > 0 ? mean(s.alt) : altBetween(middle);
    return {
      distance_m: Math.min(s.end, last.d) - first.d,
      ...(pace === undefined ? {} : { pace_s_per_km: pace }),
      ...(hr === undefined ? {} : { hr_bpm: hr }),
      ...(alt === undefined ? {} : { altitude_m: alt }),
    };
  });
  const route = routeOf(samples, stretch, first.d);
  return { points, hrSeconds, ...(route ? { route } : {}) };
}

/** Reads a value at a distance off the line between the samples either side of it. */
function interpolator(
  samples: readonly Sample[],
  read: (sample: Sample) => number | undefined
): (distance: number) => number | undefined {
  const known = samples.flatMap((s) => {
    const value = read(s);
    return value === undefined ? [] : [{ t: s.t, d: s.d, value }];
  });
  return (distance) => {
    const index = known.findIndex((s) => s.d >= distance);
    const after = known[index];
    const before = known[index - 1];
    if (!before || !after || after.t - before.t > MAX_INTERPOLATED_GAP_S) return undefined;
    const share = (distance - before.d) / (after.d - before.d);
    return before.value + share * (after.value - before.value);
  };
}

function smoothedPace(
  stretches: ReadonlyArray<{ moving_m: number; moving_s: number }>,
  index: number
): number | undefined {
  const window = stretches.slice(Math.max(0, index - PACE_SMOOTHING), index + PACE_SMOOTHING + 1);
  const metres = window.reduce((sum, s) => sum + s.moving_m, 0);
  const secs = window.reduce((sum, s) => sum + s.moving_s, 0);
  if (metres <= 0) return undefined;
  const pace = (secs / metres) * METRES_PER_KM;
  return pace > STANDING_PACE_S_PER_KM ? undefined : pace;
}

/** The track as a shape around its centre, one point per stretch. */
function routeOf(
  samples: readonly Sample[],
  stretch: number,
  start: number
): RoutePoint[] | undefined {
  const located = samples.filter(
    (s): s is Sample & { lat: number; lon: number } => s.lat !== undefined && s.lon !== undefined
  );
  if (located.length < 2) return undefined;
  const lat0 = midpoint(located.map((s) => s.lat));
  const lon0 = midpoint(located.map((s) => s.lon));
  const lonScale = METRES_PER_DEGREE * Math.cos((lat0 * Math.PI) / 180);
  const route: RoutePoint[] = [];
  let next = start;
  for (const s of located) {
    if (s.d < next && s !== located.at(-1)) continue;
    route.push({
      distance_m: s.d - start,
      east_m: (s.lon - lon0) * lonScale,
      north_m: (s.lat - lat0) * METRES_PER_DEGREE,
    });
    next = s.d + stretch;
  }
  return route;
}

/** Centre of the values' range: unlike the mean, it does not drift toward slow stretches. */
function midpoint(values: readonly number[]): number {
  // A loop, not Math.min(...values): a long run has more records than a call takes arguments.
  let low = Infinity;
  let high = -Infinity;
  for (const value of values) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return (low + high) / 2;
}

const mean = (values: readonly number[]): number =>
  values.reduce((sum, v) => sum + v, 0) / values.length;
