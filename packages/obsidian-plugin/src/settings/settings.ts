import { DEFAULT_ROOT, joinPath } from "@clearpace/core";

export interface ClearPaceSettings {
  /** Vault folder that holds plans, sessions and workouts. */
  root: string;
}

export const DEFAULT_SETTINGS: ClearPaceSettings = { root: DEFAULT_ROOT };

/** data.json is user-editable, so read it defensively and fall back field by field. */
export function readSettings(data: unknown): ClearPaceSettings {
  const raw = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
  const root = typeof raw.root === "string" ? joinPath(raw.root) : "";
  return { root: root === "" ? DEFAULT_SETTINGS.root : root };
}
