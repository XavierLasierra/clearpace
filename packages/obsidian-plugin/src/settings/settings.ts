import {
  DEFAULT_ROOT,
  EXPORT_RANGES,
  type ExportRange,
  type ExportRecord,
  type MessageKey,
  isIsoDate,
  joinPath,
  formatDuration,
  parseDuration,
  type ProfileEstimate,
  type ProfileRace,
  RACE_DISTANCES,
  readExportRecord,
  readSourceSettings,
  ROUTE_SHAPES,
  type RouteShape,
  type RunnerProfile,
  type SourceSettings,
  runnerProfile,
  seconds,
} from "@clearpace/core";

/** Built-in intensity models (core plans/methods.ts). */
export const INTENSITY_IDS = ["polarized", "pyramidal"] as const;
export type IntensityId = (typeof INTENSITY_IDS)[number];
export const ROUTE_SHAPE_LABEL: Record<RouteShape, MessageKey> = {
  off: "settings.route.off",
  trim: "settings.route.trim",
  on: "settings.route.on",
};
export const INTENSITY_LABEL: Record<IntensityId, MessageKey> = {
  polarized: "method.polarized",
  pyramidal: "method.pyramidal",
};
/** For switches, where the setting's hint explains the difference. */
export const INTENSITY_SHORT_LABEL: Record<IntensityId, MessageKey> = {
  polarized: "method.polarized.short",
  pyramidal: "method.pyramidal.short",
};

export interface ClearPaceSettings {
  /** Vault folder that holds plans, sessions and activities. */
  root: string;
  /** Keep each imported FIT or GPX file next to its activity note. */
  keepOriginal: boolean;
  /** Intensity model the "New plan" form starts with. */
  defaultIntensity: IntensityId;
  /** How much of the route the activity card draws. */
  routeShape: RouteShape;
  /**
   * Where versions up to 0.1.2 kept connected services. Only read, by DeviceSources.adopt, and
   * written back unchanged for devices that have not moved it to their own storage yet.
   */
  sources: Record<string, SourceSettings>;
  /** Runner profile for load and paces; 0 means not set. */
  hrRestBpm: number;
  hrThresholdBpm: number;
  hrMaxBpm: number;
  /** A recent race, for VDOT: distance ("" when not set), time as h:mm:ss, and date. */
  raceDistance: "" | (typeof RACE_DISTANCES)[number];
  raceTime: string;
  raceDate: string;
  /** Alerts the user chose "keep plan" for, as "<plan>:<week>:<level>" ids. */
  keptAlerts: string[];
  /** How far ahead the last export for the watch reached, offered again next time. */
  exportRange: ExportRange;
  /** What that export held, to remind when it is out of date; null for no reminder. */
  lastExport: ExportRecord | null;
  /** AI apps: what they may do and see, and the local port they connect to. */
  aiEditPlans: boolean;
  aiShareHeartRate: boolean;
  aiShareRuns: boolean;
  aiPort: number;
}

export const DEFAULT_SETTINGS: ClearPaceSettings = {
  root: DEFAULT_ROOT,
  keepOriginal: true,
  defaultIntensity: "polarized",
  routeShape: "trim",
  sources: {},
  hrRestBpm: 0,
  hrThresholdBpm: 0,
  hrMaxBpm: 0,
  raceDistance: "",
  raceTime: "",
  raceDate: "",
  keptAlerts: [],
  exportRange: "two-weeks",
  lastExport: null,
  aiEditPlans: true,
  aiShareHeartRate: true,
  aiShareRuns: true,
  aiPort: 21097,
};

/** Ports below this need administrator rights. */
export const MIN_PORT = 1024;
export const MAX_PORT = 65535;

export const isPort = (value: number): boolean =>
  Number.isInteger(value) && value >= MIN_PORT && value <= MAX_PORT;

/** Kept alerts older than this many are forgotten; a year of weekly alerts fits. */
const MAX_KEPT_ALERTS = 104;

/** Heart rates outside this range are typing mistakes, so they read as not set. */
const HR_MIN_BPM = 30;
export const HR_MAX_BPM = 230;

/** Subfolder of the root watched for activity files to import. */
const IMPORT_FOLDER = "Import";

const RACE_TIME = /^\d{1,2}(:\d{2}){1,2}$/;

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
  return {
    root: root === "" ? DEFAULT_SETTINGS.root : root,
    keepOriginal: flag(raw.keepOriginal, DEFAULT_SETTINGS.keepOriginal),
    defaultIntensity: (INTENSITY_IDS as readonly unknown[]).includes(raw.defaultIntensity)
      ? (raw.defaultIntensity as IntensityId)
      : DEFAULT_SETTINGS.defaultIntensity,
    routeShape:
      ROUTE_SHAPES.find((shape) => shape === raw.routeShape) ?? DEFAULT_SETTINGS.routeShape,
    sources: readSourceSettings(raw.sources),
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
    exportRange:
      EXPORT_RANGES.find((range) => range === raw.exportRange) ?? DEFAULT_SETTINGS.exportRange,
    lastExport: readExportRecord(raw.lastExport),
    aiEditPlans: flag(raw.aiEditPlans, DEFAULT_SETTINGS.aiEditPlans),
    aiShareHeartRate: flag(raw.aiShareHeartRate, DEFAULT_SETTINGS.aiShareHeartRate),
    aiShareRuns: flag(raw.aiShareRuns, DEFAULT_SETTINGS.aiShareRuns),
    aiPort:
      typeof raw.aiPort === "number" && isPort(raw.aiPort) ? raw.aiPort : DEFAULT_SETTINGS.aiPort,
  };
}

export const importFolder = (settings: ClearPaceSettings): string =>
  joinPath(settings.root, IMPORT_FOLDER);

/** True once the profile has the recent race that sets training paces. */
export const hasRace = ({ raceDistance, raceTime }: ClearPaceSettings): boolean =>
  raceDistance !== "" && raceTime !== "";

/** The estimates for profile fields left empty; a race is one value, so it fills in whole. */
export function emptyFieldEstimates(
  settings: ClearPaceSettings,
  { hr_max_bpm, hr_threshold_bpm, race }: ProfileEstimate
): Partial<ClearPaceSettings> {
  return {
    ...(settings.hrMaxBpm === 0 && hr_max_bpm !== undefined ? { hrMaxBpm: hr_max_bpm } : {}),
    ...(settings.hrThresholdBpm === 0 && hr_threshold_bpm !== undefined
      ? { hrThresholdBpm: hr_threshold_bpm }
      : {}),
    ...(race && !hasRace(settings)
      ? {
          raceDistance: race.distance,
          raceTime: formatDuration(seconds(race.time_s)),
          raceDate: race.date,
        }
      : {}),
  };
}

/** The recent race in the profile; undefined until both its distance and time are set. */
export function profileRace(settings: ClearPaceSettings): ProfileRace | undefined {
  const { raceDistance, raceTime, raceDate } = settings;
  const time_s = parseDuration(raceTime);
  if (raceDistance === "" || time_s === undefined) return undefined;
  return { distance: raceDistance, time_s, ...(raceDate === "" ? {} : { date: raceDate }) };
}

/** The runner profile the core uses for load and paces. */
export function profileFrom(settings: ClearPaceSettings): RunnerProfile {
  const race = profileRace(settings);
  return runnerProfile({
    hr_rest_bpm: settings.hrRestBpm,
    hr_threshold_bpm: settings.hrThresholdBpm,
    ...(race ? { race } : {}),
  });
}
