import { DEFAULT_ROOT, joinPath } from "@clearpace/core";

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
}

export const DEFAULT_SETTINGS: ClearPaceSettings = {
  root: DEFAULT_ROOT,
  keepOriginal: true,
  garminKeySecret: "",
  garminKeyExpires: "",
  garminSyncOnStartup: false,
};

/** Subfolder of the root watched for activity files to import. */
export const IMPORT_FOLDER = "Import";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** data.json is user-editable, so read it defensively and fall back field by field. */
export function readSettings(data: unknown): ClearPaceSettings {
  const raw = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
  const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
  const flag = (value: unknown, fallback: boolean): boolean =>
    typeof value === "boolean" ? value : fallback;
  const date = (value: unknown): string => (ISO_DATE.test(text(value)) ? text(value) : "");

  const root = joinPath(text(raw.root));
  const synced = date(raw.garminSyncedThrough);
  return {
    root: root === "" ? DEFAULT_SETTINGS.root : root,
    keepOriginal: flag(raw.keepOriginal, DEFAULT_SETTINGS.keepOriginal),
    garminKeySecret: text(raw.garminKeySecret),
    garminKeyExpires: date(raw.garminKeyExpires),
    garminSyncOnStartup: flag(raw.garminSyncOnStartup, DEFAULT_SETTINGS.garminSyncOnStartup),
    ...(synced === "" ? {} : { garminSyncedThrough: synced }),
  };
}

export const importFolder = (settings: ClearPaceSettings): string =>
  joinPath(settings.root, IMPORT_FOLDER);
