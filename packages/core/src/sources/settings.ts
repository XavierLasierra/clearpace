import { daysBetween, isIsoDate } from "../tracking/dates";
import { SOURCES } from "./registry";

/** What ClearPace keeps per connected service; the key itself stays in secret storage. */
export interface SourceSettings {
  /** Id of the Obsidian secret holding the key. */
  readonly secretId: string;
  /** YYYY-MM-DD the key expires; empty when unknown or never. */
  readonly expires: string;
  readonly syncOnStartup: boolean;
  /** Last date synced, YYYY-MM-DD. */
  readonly syncedThrough?: string;
  /** First day the first sync covers, YYYY-MM-DD; unused once something is synced. */
  readonly syncFrom?: string;
}

/** A week's notice before a key expires. */
export const EXPIRY_WARNING_DAYS = 7;

/** Settings per known service, read defensively: unknown ids and broken entries are dropped. */
export function readSourceSettings(raw: unknown): Record<string, SourceSettings> {
  if (typeof raw !== "object" || raw === null) return {};
  const result: Record<string, SourceSettings> = {};
  for (const { id } of SOURCES) {
    const entry = (raw as Record<string, unknown>)[id];
    if (typeof entry !== "object" || entry === null) continue;
    const { secretId, expires, syncOnStartup, syncedThrough, syncFrom } = entry as Record<
      string,
      unknown
    >;
    if (typeof secretId !== "string" || secretId.trim() === "") continue;
    const date = (value: unknown) =>
      typeof value === "string" && isIsoDate(value) ? value : undefined;
    const synced = date(syncedThrough);
    const from = date(syncFrom);
    result[id] = {
      secretId: secretId.trim(),
      expires: date(expires) ?? "",
      syncOnStartup: syncOnStartup === true,
      ...(synced === undefined ? {} : { syncedThrough: synced }),
      ...(from === undefined ? {} : { syncFrom: from }),
    };
  }
  return result;
}

export type ExpiryStatus =
  | { readonly kind: "ok" }
  | { readonly kind: "expiring"; readonly days: number }
  | { readonly kind: "expired" };

/** Whether a key needs renewing soon; an unknown expiry counts as fine. */
export function expiryStatus(expires: string, today: string): ExpiryStatus {
  if (!isIsoDate(expires)) return { kind: "ok" };
  const days = daysBetween(today, expires);
  if (days < 0) return { kind: "expired" };
  return days <= EXPIRY_WARNING_DAYS ? { kind: "expiring", days } : { kind: "ok" };
}
