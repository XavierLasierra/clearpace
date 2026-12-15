import type { ActivitySport } from "../vault/schema";

/** A parsed activity file, before it becomes an activity note. Values are SI. */
export interface LapSummary {
  readonly distance_m: number;
  readonly duration_s: number;
  readonly hr_avg_bpm?: number;
}

export interface ActivitySummary {
  /** Runs and strength workouts become activities; other sports are skipped (D-013). */
  readonly type: ActivitySport | undefined;
  /** Sport as the file names it, for messages ("cycling", "running"). */
  readonly sport: string;
  /** Local start with offset, e.g. 2026-12-15T07:30:00+01:00. */
  readonly start: string;
  /** Local calendar date of the start, YYYY-MM-DD. */
  readonly date: string;
  readonly distance_m: number;
  /** Moving (timer) time. */
  readonly duration_s: number;
  readonly hr_avg_bpm?: number;
  readonly hr_max_bpm?: number;
  readonly laps: readonly LapSummary[];
  /** Stable across re-downloads of the same recording, for duplicate detection. */
  readonly sourceId: string;
  readonly origin: "fit" | "gpx";
}

/** Minutes east of UTC at a given instant; the runtime's zone unless the file says better. */
export type OffsetAt = (utcMs: number) => number;

export const runtimeOffset: OffsetAt = (utcMs) => -new Date(utcMs).getTimezoneOffset();

const MS_PER_MINUTE = 60_000;

/** ISO 8601 local time with offset, and its calendar date. */
export function localTime(utcMs: number, offsetMinutes: number): { start: string; date: string } {
  const local = new Date(utcMs + offsetMinutes * MS_PER_MINUTE).toISOString().slice(0, 19);
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return { start: `${local}${sign}${hh}:${mm}`, date: local.slice(0, 10) };
}

/** cyrb53: a fast 53-bit string hash, enough to tell files apart (not for security). */
export function hash53(input: string | Uint8Array, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  const length = input.length;
  for (let i = 0; i < length; i++) {
    const ch = typeof input === "string" ? input.charCodeAt(i) : (input[i] ?? 0);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
