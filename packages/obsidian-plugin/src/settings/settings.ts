import { DEFAULT_ROOT, joinPath } from "@clearpace/core";

export interface ClearPaceSettings {
  /** Vault folder that holds plans, sessions and workouts. */
  root: string;
  /** Keep each imported FIT or GPX file next to its workout note (D-002, D-014). */
  keepOriginal: boolean;
}

export const DEFAULT_SETTINGS: ClearPaceSettings = { root: DEFAULT_ROOT, keepOriginal: true };

/** Subfolder of the root watched for activity files to import. */
export const IMPORT_FOLDER = "Import";

/** data.json is user-editable, so read it defensively and fall back field by field. */
export function readSettings(data: unknown): ClearPaceSettings {
  const raw = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
  const root = typeof raw.root === "string" ? joinPath(raw.root) : "";
  return {
    root: root === "" ? DEFAULT_SETTINGS.root : root,
    keepOriginal:
      typeof raw.keepOriginal === "boolean" ? raw.keepOriginal : DEFAULT_SETTINGS.keepOriginal,
  };
}

export const importFolder = (settings: ClearPaceSettings): string =>
  joinPath(settings.root, IMPORT_FOLDER);
