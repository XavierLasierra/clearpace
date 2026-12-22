import {
  formatDuration,
  formatKm,
  formatPace,
  METRES_PER_KM,
  metres,
  seconds,
  secondsPerKm,
} from "../units/units";
import { climbOf, matchRepeatedSpots, MIN_CLIMB_M, smoothGpsAltitude } from "./elevation";
import type { ActivityStreams, RoutePoint } from "./streams";
import { hrZones, timeInZones, type ZoneBounds } from "./zones";

/** How much of the route the card draws: none, all but its ends, or all of it. */
export const ROUTE_SHAPES = ["off", "trim", "on"] as const;
export type RouteShape = (typeof ROUTE_SHAPES)[number];

/**
 * "trim" leaves out this much at each end, where most runs start and finish: at home. The cut
 * happens before the shape is scaled, so its size gives nothing away; a loop still shows a gap
 * near where it started, so this hides the door, not the neighbourhood.
 */
export const ROUTE_TRIM_M = 200;
/** Flatter runs get no elevation chart: the line would only show GPS noise. */
export const MIN_ELEVATION_RANGE_M = 5;
/** Heart-rate charts leave this much room above and below the run's range. */
const HR_MARGIN_BPM = 5;
/**
 * Room above and below the pace line: a share of its range, or of its top speed when the run
 * was steady, so an even run sits mid-chart instead of along an edge.
 */
const SPEED_PADDING_SHARE = 0.1;
const STEADY_PADDING_SHARE = 0.03;

export interface Series {
  /** One value per point; undefined where the file has none (or the runner stood still). */
  readonly values: ReadonlyArray<number | undefined>;
  readonly min: number;
  readonly max: number;
}

export interface ZoneTime {
  /** 1 to 5. */
  readonly zone: number;
  readonly seconds: number;
  /** Share of the time with heart rate, 0 to 1. */
  readonly share: number;
  readonly time: string;
  /** "142–150 bpm", "< 142 bpm" or "≥ 167 bpm". */
  readonly range: string;
}

export interface RouteShapeView {
  /** North up, scaled so the longer side is 1: x runs to `width`, y to `height`. */
  readonly points: ReadonlyArray<readonly [x: number, y: number]>;
  readonly width: number;
  readonly height: number;
  /** True when the first and last stretch are left out. */
  readonly trimmed: boolean;
}

export interface ActivityProfile {
  /** Each point's position along the run, 0 to 1. */
  readonly at: readonly number[];
  readonly distance_m: readonly number[];
  /** Metres per second, so faster is higher, as in the laps chart. */
  readonly speed: Series;
  readonly hr?: Series & { readonly zones?: ZoneBounds };
  readonly altitude?: Series & {
    readonly gain_m: number;
    /** True when the file names no barometer: altitude is smoothed GPS and the gain an estimate. */
    readonly estimated: boolean;
  };
  readonly zones?: readonly ZoneTime[];
  readonly route?: RouteShapeView;
  /** The file has a route but the runner turned its drawing off. */
  readonly routeOff?: true;
}

export interface ProfileOptions {
  readonly thresholdHr?: number;
  readonly route: RouteShape;
}

/** Charts along the run from its per-second records; undefined without a usable pace. */
export function activityProfile(
  streams: ActivityStreams,
  options: ProfileOptions
): ActivityProfile | undefined {
  const { points } = streams;
  const total = points.at(-1)?.distance_m ?? 0;
  const speeds = points.map((p) =>
    p.pace_s_per_km === undefined ? undefined : METRES_PER_KM / p.pace_s_per_km
  );
  const speedRange = rangeOf(speeds);
  if (total <= 0 || !speedRange) return undefined;

  const zones = hrZones(options.thresholdHr);
  const hrs = points.map((p) => p.hr_bpm);
  const hrRange = rangeOf(hrs);
  const altitude = altitudeOf(streams);
  const zoneTimes = zones && streams.hrSeconds.size > 0 ? zoneTimesOf(streams, zones) : undefined;
  const route =
    options.route === "off" || !streams.route
      ? undefined
      : routeShape(streams.route, total, options.route);

  return {
    at: points.map((p) => p.distance_m / total),
    distance_m: points.map((p) => p.distance_m),
    speed: { values: speeds, ...padded(speedRange) },
    ...(hrRange
      ? {
          hr: {
            values: hrs,
            min: hrRange[0] - HR_MARGIN_BPM,
            max: hrRange[1] + HR_MARGIN_BPM,
            ...(zones ? { zones } : {}),
          },
        }
      : {}),
    ...(altitude ? { altitude } : {}),
    ...(zoneTimes ? { zones: zoneTimes } : {}),
    ...(route ? { route } : {}),
    ...(options.route === "off" && streams.route ? { routeOff: true as const } : {}),
  };
}

/** What a point of the charts says, for the caption under them. */
export function profileReadout(
  profile: ActivityProfile,
  index: number
): { distance: string; pace?: string; hr?: number; altitude?: number } {
  const speed = profile.speed.values[index];
  const hr = profile.hr?.values[index];
  const altitude = profile.altitude?.values[index];
  return {
    distance: formatKm(metres(profile.distance_m[index] ?? 0), 2),
    ...(speed === undefined ? {} : { pace: formatPace(secondsPerKm(METRES_PER_KM / speed)) }),
    ...(hr === undefined ? {} : { hr: Math.round(hr) }),
    ...(altitude === undefined ? {} : { altitude: Math.round(altitude) }),
  };
}

function padded([low, high]: readonly [number, number]): { min: number; max: number } {
  const pad = Math.max((high - low) * SPEED_PADDING_SHARE, high * STEADY_PADDING_SHARE);
  return { min: Math.max(0, low - pad), max: high + pad };
}

function rangeOf(values: ReadonlyArray<number | undefined>): readonly [number, number] | undefined {
  const present = values.filter((v): v is number => v !== undefined);
  return present.length === 0 ? undefined : [Math.min(...present), Math.max(...present)];
}

function altitudeOf({ points, route, barometer }: ActivityStreams): ActivityProfile["altitude"] {
  const raw = points.map((p) => p.altitude_m);
  const at = points.map((p) => p.distance_m);
  const values = barometer
    ? raw
    : smoothGpsAltitude(at, route ? matchRepeatedSpots(at, raw, route) : raw);
  const range = rangeOf(values);
  if (!range || range[1] - range[0] < MIN_ELEVATION_RANGE_M) return undefined;
  return {
    values,
    min: range[0],
    max: range[1],
    gain_m: barometer
      ? Math.round(barometer.ascent_m ?? climbOf(raw, MIN_CLIMB_M.barometer))
      : climbOf(values, MIN_CLIMB_M.gps),
    estimated: !barometer,
  };
}

function zoneTimesOf(streams: ActivityStreams, zones: ZoneBounds): ZoneTime[] {
  const secs = timeInZones(streams.hrSeconds, zones);
  const total = secs.reduce((sum, s) => sum + s, 0);
  return secs.map((s, i) => ({
    zone: i + 1,
    seconds: s,
    share: total > 0 ? s / total : 0,
    time: formatDuration(seconds(Math.round(s))),
    range: zoneRange(zones[i]),
  }));
}

function zoneRange(bounds: readonly [number, number] | undefined): string {
  if (!bounds) return "";
  const [low, high] = bounds;
  if (low <= 0) return `< ${high} bpm`;
  if (high === Infinity) return `≥ ${low} bpm`;
  return `${low}–${high - 1} bpm`;
}

function routeShape(
  route: readonly RoutePoint[],
  total: number,
  shape: Exclude<RouteShape, "off">
): RouteShapeView | undefined {
  const kept =
    shape === "trim"
      ? route.filter((p) => p.distance_m >= ROUTE_TRIM_M && p.distance_m <= total - ROUTE_TRIM_M)
      : route;
  if (kept.length < 2) return undefined;
  const east = kept.map((p) => p.east_m);
  const north = kept.map((p) => p.north_m);
  const [minE, maxE, minN, maxN] = [
    Math.min(...east),
    Math.max(...east),
    Math.min(...north),
    Math.max(...north),
  ];
  const width = maxE - minE;
  const height = maxN - minN;
  const size = Math.max(width, height);
  if (size <= 0) return undefined;
  return {
    points: kept.map((p) => [(p.east_m - minE) / size, (maxN - p.north_m) / size] as const),
    width: width / size,
    height: height / size,
    trimmed: shape === "trim",
  };
}
