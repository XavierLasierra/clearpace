import { activePlanIds } from "../tracking/match";
import { addDays, isIsoDate } from "../tracking/dates";
import type { NoteIndex } from "../vault/note-index";

/** Without an older plan, the first sync reaches this far back. */
export const FIRST_SYNC_DAYS = 30;
/**
 * The oldest start offered. Garmin documents no limit on activity history; a year keeps the first
 * sync, which downloads runs one at a time, to a reasonable length.
 */
export const MAX_FIRST_SYNC_DAYS = 365;

export const oldestFirstSync = (today: string): string => addDays(today, -MAX_FIRST_SYNC_DAYS);

/** Suggested first day to sync: the start of the earliest active plan, or a month ago if sooner. */
export function firstSyncStart(index: NoteIndex, today: string): string {
  const active = activePlanIds(
    index.plans().map(([, plan]) => plan),
    today
  );
  const start = index
    .sessions()
    .flatMap(([, session]) => (active.has(session.plan) ? [session.date] : []))
    .reduce((a, b) => (b < a ? b : a), addDays(today, -FIRST_SYNC_DAYS));
  const oldest = oldestFirstSync(today);
  return start < oldest ? oldest : start;
}

export const isFirstSyncStart = (date: string, today: string): boolean =>
  isIsoDate(date) && date >= oldestFirstSync(today) && date <= today;
