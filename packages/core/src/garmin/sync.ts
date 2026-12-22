import { importActivityFiles, type ImportContext, type ImportOutcome } from "../activities/import";
import type { GarminClient } from "./client";

const PAGE_SIZE = 20;
/** Upper bound on pages per sync, so a wrong date range cannot loop for long. */
const MAX_PAGES = 50;
const MS_PER_DAY = 86_400_000;
/**
 * Look a week back from the last sync: Garmin filters by activity date, so a run the watch uploads
 * late, or one whose import failed, would otherwise never arrive.
 */
const OVERLAP_DAYS = 7;
/** First sync reaches this far back. */
export const FIRST_SYNC_DAYS = 30;

export interface SyncResult {
  readonly outcomes: readonly ImportOutcome[];
  /** Pass back as `lastSyncDate` next time. */
  readonly syncedThrough: string;
}

const isoDate = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * Garmin type keys ClearPace imports: runs (running, trail_running, treadmill_running…) and
 * strength_training.
 */
export const isImportedType = (typeKey: string): boolean =>
  typeKey.includes("running") || typeKey === "strength_training";

/**
 * Pulls runs and strength workouts since the last sync and imports them through the file import, so
 * a run imported by hand and synced later is one activity (D-010).
 */
export async function syncGarmin(
  client: GarminClient,
  context: ImportContext,
  lastSyncDate: string | undefined,
  nowMs: number = Date.now()
): Promise<SyncResult> {
  const fromMs =
    lastSyncDate === undefined
      ? nowMs - FIRST_SYNC_DAYS * MS_PER_DAY
      : Date.parse(lastSyncDate) - OVERLAP_DAYS * MS_PER_DAY;
  const query = { startDate: isoDate(fromMs), endDate: isoDate(nowMs) };

  const outcomes: ImportOutcome[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const activities = await client.listActivities({
      ...query,
      start: page * PAGE_SIZE,
      limit: PAGE_SIZE,
    });
    for (const activity of activities.filter((a) => isImportedType(a.typeKey))) {
      const zip = await client.downloadActivity(activity.id);
      outcomes.push(
        ...(await importActivityFiles(context, [{ name: `garmin-${activity.id}.zip`, bytes: zip }]))
      );
    }
    if (activities.length < PAGE_SIZE) break;
  }
  return { outcomes, syncedThrough: query.endDate };
}
