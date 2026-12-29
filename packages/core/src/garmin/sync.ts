import { localTime, runtimeOffset } from "../activities/activity";
import { importActivityFiles, type ImportContext, type ImportOutcome } from "../activities/import";
import { FIRST_SYNC_DAYS } from "../sources/first-sync";
import type { SourceSyncResult, SyncSince } from "../sources/source";
import { addDays } from "../tracking/dates";
import type { GarminClient } from "./client";

const PAGE_SIZE = 20;
/** Upper bound on pages per window, so a wrong date range cannot loop for long. */
const MAX_PAGES = 50;
/**
 * Look a week back from the last sync: Garmin filters by activity date, so a run the watch uploads
 * late, or one whose import failed, would otherwise never arrive.
 */
const OVERLAP_DAYS = 7;
/** A long sync goes month by month, oldest first, so one that is cut short resumes near there. */
const WINDOW_DAYS = 30;

/**
 * Garmin type keys ClearPace imports: runs (running, trail_running, treadmill_running…) and
 * strength_training.
 */
export const isImportedType = (typeKey: string): boolean =>
  typeKey.includes("running") || typeKey === "strength_training";

/**
 * Pulls runs and strength workouts since the last sync and imports them through the file import, so
 * a run imported by hand and synced later is one activity.
 */
export async function syncGarmin(
  client: GarminClient,
  context: ImportContext,
  since: SyncSince = {},
  nowMs: number = Date.now()
): Promise<SourceSyncResult> {
  // Garmin dates activities by local time, so a UTC date would miss the morning's run in Asia.
  const today = localTime(nowMs, (context.offsetAt ?? runtimeOffset)(nowMs)).date;
  let startDate =
    since.lastSync === undefined
      ? (since.from ?? addDays(today, -FIRST_SYNC_DAYS))
      : addDays(since.lastSync, -OVERLAP_DAYS);

  const outcomes: ImportOutcome[] = [];
  let syncedThrough: string | undefined;
  do {
    const windowEnd = addDays(startDate, WINDOW_DAYS);
    const endDate = windowEnd < today ? windowEnd : today;
    try {
      await syncWindow(client, context, { startDate, endDate }, outcomes);
    } catch (error) {
      if (syncedThrough === undefined) throw error;
      return { outcomes, syncedThrough, error };
    }
    syncedThrough = endDate;
    startDate = addDays(endDate, 1);
  } while (startDate <= today);
  return { outcomes, syncedThrough };
}

async function syncWindow(
  client: GarminClient,
  context: ImportContext,
  dates: { readonly startDate: string; readonly endDate: string },
  outcomes: ImportOutcome[]
): Promise<void> {
  const downloads: { readonly id: string; readonly zip: Uint8Array }[] = [];
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const activities = await client.listActivities({
        ...dates,
        start: page * PAGE_SIZE,
        limit: PAGE_SIZE,
      });
      for (const { id } of activities.filter((a) => isImportedType(a.typeKey))) {
        downloads.push({ id, zip: await client.downloadActivity(id) });
      }
      if (activities.length < PAGE_SIZE) break;
    }
  } finally {
    // Also after an error: what arrived is imported, so one bad download does not hold back the
    // rest. In upload order, because two equal runs on one day share a name and the second gets
    // " 2": a device that syncs after each run and one that syncs both at once must agree on it.
    downloads.sort((a, b) => Number(a.id) - Number(b.id));
    for (const { id, zip } of downloads) {
      const imported = await importActivityFiles(context, [
        { name: `garmin-${id}.zip`, bytes: zip },
      ]);
      // An activity without a recording has nothing to import, and nothing the runner can fix.
      outcomes.push(...imported.filter((o) => o.status !== "empty"));
    }
  }
}
