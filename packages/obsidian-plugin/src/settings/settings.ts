import {
  DEFAULT_ROOT,
  joinPath,
  parseDuration,
  RACE_DISTANCES,
  type RunnerProfile,
  runnerProfile,
} from "@clearpace/core";

export interface ClearPaceSettings {
  /** Vault folder that holds plans, sessions and workouts. */
  root: string;
  /** Keep each imported FIT or GPX file next to its workout note (D-002, D-014). */
  keepOriginal: boolean;
  /** Name of the Obsidian secret holding the Garmin key; the key itself never enters data.json. */
  garminKeySecret: string;
  /** YYYY-MM-DD the Garmin key expires, for the reminder; empty when unknown. */
  garminKeyExpires: string;
  garminSyncOnStartup: boolean;
  /** Date the last successful sync reached; the next sync starts a day before it. */
  garminSyncedThrough?: string;
  /** Runner profile for load and paces (D-016); 0 means not set. */
  hrRestBpm: number;
  hrThresholdBpm: number;
  hrMaxBpm: number;
  /** A recent race, for VDOT: distance ("" when not set), time as h:mm:ss, and date. */
  raceDistance: "" | (typeof RACE_DISTANCES)[number];
  raceTime: string;
  raceDate: string;
  /** Alerts the user chose "keep plan" for, as "<plan>:<week>:<level>" ids. */
  keptAlerts: string[];
}

export const DEFAULT_SETTINGS: ClearPaceSettings = {
  root: DEFAULT_ROOT,
  keepOriginal: true,
  garminKeySecret: "",
  garminKeyExpires: "",
  garminSyncOnStartup: false,
  hrRestBpm: 0,
  hrThresholdBpm: 0,
  hrMaxBpm: 0,
  raceDistance: "",
  raceTime: "",
  raceDate: "",
  keptAlerts: [],
};

/** Kept alerts older than this many are forgotten; a year of weekly alerts fits. */
const MAX_KEPT_ALERTS = 104;

/** Heart rates outside this range are typing mistakes, so they read as not set. */
export const HR_MIN_BPM = 30;
export const HR_MAX_BPM = 230;

/** Subfolder of the root watched for activity files to import. */
export const IMPORT_FOLDER = "Import";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const RACE_TIME = /^\d{1,2}(:\d{2}){1,2}$/;
const ISO_DATE_LENGTH = 10;

/** A real calendar date written YYYY-MM-DD ("2026-02-30" is not). */
export function isIsoDate(text: string): boolean {
  if (!ISO_DATE.test(text)) return false;
  const parsed = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, ISO_DATE_LENGTH) === text;
}

/** A race time written mm:ss or h:mm:ss, longer than zero. */
export function isRaceTime(text: string): boolean {
  return RACE_TIME.test(text) && (parseDuration(text) ?? 0) > 0;
}

/** 0 (not set) or a whole number of beats per minute in the plausible range. */
export function isHeartRate(value: number): boolean {
  return value === 0 || (Number.isInteger(value) && value >= HR_MIN_BPM && value <= HR_MAX_BPM);
}

/** data.json is user-editable, so read it defensively and fall back field by field. */
export function readSettings(data: unknown): ClearPaceSettings {
  const raw = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
  const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
  const flag = (value: unknown, fallback: boolean): boolean =>
    typeof value === "boolean" ? value : fallback;
  const date = (value: unknown): string => (isIsoDate(text(value)) ? text(value) : "");
  const bpm = (value: unknown): number =>
    typeof value === "number" && isHeartRate(value) ? value : 0;
  const distance = RACE_DISTANCES.find((d) => d === raw.raceDistance) ?? "";
  const time = isRaceTime(text(raw.raceTime)) ? text(raw.raceTime) : "";

  const root = joinPath(text(raw.root));
  const synced = date(raw.garminSyncedThrough);
  return {
    root: root === "" ? DEFAULT_SETTINGS.root : root,
    keepOriginal: flag(raw.keepOriginal, DEFAULT_SETTINGS.keepOriginal),
    garminKeySecret: text(raw.garminKeySecret),
    garminKeyExpires: date(raw.garminKeyExpires),
    garminSyncOnStartup: flag(raw.garminSyncOnStartup, DEFAULT_SETTINGS.garminSyncOnStartup),
    ...(synced === "" ? {} : { garminSyncedThrough: synced }),
    hrRestBpm: bpm(raw.hrRestBpm),
    hrThresholdBpm: bpm(raw.hrThresholdBpm),
    hrMaxBpm: bpm(raw.hrMaxBpm),
    raceDistance: distance,
    raceTime: time,
    raceDate: date(raw.raceDate),
    keptAlerts: Array.isArray(raw.keptAlerts)
      ? [...new Set(raw.keptAlerts.filter((id): id is string => typeof id === "string"))].slice(
          -MAX_KEPT_ALERTS
        )
      : [],
  };
}

export const importFolder = (settings: ClearPaceSettings): string =>
  joinPath(settings.root, IMPORT_FOLDER);

/** The runner profile the core uses for load and paces. */
export function profileFrom(settings: ClearPaceSettings): RunnerProfile {
  const time_s = parseDuration(settings.raceTime);
  return runnerProfile({
    hr_rest_bpm: settings.hrRestBpm,
    hr_threshold_bpm: settings.hrThresholdBpm,
    ...(settings.raceDistance !== "" && time_s !== undefined
      ? { race: { distance: settings.raceDistance, time_s } }
      : {}),
  });
}
