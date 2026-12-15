import { type ActivitySummary, hash53, type OffsetAt, localTime, runtimeOffset } from "./activity";

const EARTH_RADIUS_M = 6_371_008.8;
const RUN_TYPES = new Set(["running", "run", "9", "trail_running", "treadmill_running"]);

// SHORTCUT(clearpace): GPX is read with regular expressions, not an XML parser — ceiling: track points
// with lat/lon attributes, <time>, and a heart-rate extension element; CDATA, entities in values
// and multiple tracks are not handled; upgrade: when a real export from a supported app fails.
const TRKPT = /<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g;
const ATTR = (name: string) => new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`);
const TIME = /<time>\s*([^<\s]+)\s*<\/time>/;
const HEART_RATE = /<(?:\w+:)?hr>\s*(\d+)\s*<\/(?:\w+:)?hr>/;
const TYPE = /<trk>[\s\S]*?<type>\s*([^<]+?)\s*<\/type>/;

interface Point {
  lat: number;
  lon: number;
  timeMs: number;
  hr?: number;
}

function haversine(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

function points(gpx: string): Point[] {
  const result: Point[] = [];
  for (const [, attrs = "", inner = ""] of gpx.matchAll(TRKPT)) {
    const lat = Number(ATTR("lat").exec(attrs)?.[1]);
    const lon = Number(ATTR("lon").exec(attrs)?.[1]);
    const timeMs = Date.parse(TIME.exec(inner)?.[1] ?? "");
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Number.isNaN(timeMs)) continue;
    const hr = Number(HEART_RATE.exec(inner)?.[1]);
    result.push({ lat, lon, timeMs, ...(hr > 0 ? { hr } : {}) });
  }
  return result;
}

/**
 * Summarises a GPX track. GPX has no laps or moving time, so duration is first to last point
 * and there are no laps. A track without a type counts as a run.
 */
export function parseGpxActivity(gpx: string, offsetAt: OffsetAt = runtimeOffset): ActivitySummary {
  const track = points(gpx);
  const first = track[0];
  const last = track[track.length - 1];
  if (!first || !last || track.length < 2) {
    throw new Error("not a GPX track (fewer than two timed points)");
  }

  let distance = 0;
  for (let i = 1; i < track.length; i++) {
    const previous = track[i - 1];
    const current = track[i];
    if (previous && current) distance += haversine(previous, current);
  }

  const heartRates = track.flatMap((p) => (p.hr === undefined ? [] : [p.hr]));
  const hrAvg =
    heartRates.length > 0
      ? Math.round(heartRates.reduce((sum, hr) => sum + hr, 0) / heartRates.length)
      : undefined;
  const hrMax = heartRates.length > 0 ? Math.max(...heartRates) : undefined;

  const type = TYPE.exec(gpx)?.[1]?.toLowerCase();
  return {
    type: type === undefined || RUN_TYPES.has(type) ? "run" : undefined,
    sport: type ?? "running",
    ...localTime(first.timeMs, offsetAt(first.timeMs)),
    distance_m: Math.round(distance * 10) / 10,
    duration_s: Math.round((last.timeMs - first.timeMs) / 1000),
    ...(hrAvg === undefined ? {} : { hr_avg_bpm: hrAvg }),
    ...(hrMax === undefined ? {} : { hr_max_bpm: hrMax }),
    laps: [],
    sourceId: `gpx-${hash53(gpx)}`,
    origin: "gpx",
  };
}
