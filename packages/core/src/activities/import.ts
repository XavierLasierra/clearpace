import type { Translate } from "../i18n/translator";
import type { RunnerProfile } from "../paces/load";
import type { NoteIndex } from "../vault/note-index";
import { type VaultLayout, activityNotePath, wikiLink } from "../vault/paths";
import type { ActivityNote } from "../vault/schema";
import { createNote, type Store } from "../vault/store";
import { type OffsetAt, runtimeOffset } from "./activity";
import { type ActivityFile, activityFormat, decodeText, expandArchive } from "./archive";
import { parseFitActivity } from "./fit";
import { parseGpxActivity } from "./gpx";
import { loadFor } from "./load";
import { toActivityNote, activityBody, activityTitle } from "./activity-note";
import { errorMessage } from "../errors";

export type ImportOutcome =
  | { status: "imported"; file: string; path: string }
  | { status: "duplicate"; file: string; path: string }
  | { status: "not-running"; file: string; sport: string }
  /** A ZIP without FIT or GPX files. */
  | { status: "empty"; file: string }
  /** `archive` is the ZIP the file came in. */
  | { status: "failed"; file: string; reason: string; archive?: string };

export interface ImportContext {
  readonly store: Store;
  readonly layout: VaultLayout;
  readonly index: NoteIndex;
  readonly t: Translate;
  /** Copy the original file next to its note; off drops it after import. */
  readonly keepOriginal: boolean;
  readonly offsetAt?: OffsetAt;
  /** For the activity's training load; without it, no load is written. */
  readonly profile?: RunnerProfile;
  /** Link target of the daily note for a date, when the user keeps daily notes. */
  readonly dailyNote?: (date: string) => string | undefined;
}

/**
 * Imports activity files (FIT, GPX, or ZIPs of them) as activity notes. Each file, or each one
 * inside a ZIP, gets one outcome; a file already imported, here or in this batch, is reported as
 * a duplicate.
 */
export async function importActivityFiles(
  context: ImportContext,
  files: readonly ActivityFile[]
): Promise<ImportOutcome[]> {
  const seenInBatch = new Map<string, string>();
  const outcomes: ImportOutcome[] = [];
  for (const file of files) {
    let entries: ActivityFile[] | undefined;
    try {
      entries = expandArchive(file);
    } catch (error) {
      outcomes.push({ status: "failed", file: file.name, reason: errorMessage(error) });
      continue;
    }
    if (entries === undefined) {
      outcomes.push(await importOne(context, file, seenInBatch));
      continue;
    }
    if (entries.length === 0) outcomes.push({ status: "empty", file: file.name });
    for (const entry of entries) {
      const outcome = await importOne(context, entry, seenInBatch);
      outcomes.push(outcome.status === "failed" ? { ...outcome, archive: file.name } : outcome);
    }
  }
  return outcomes;
}

/** Names of the given files that were not fully imported, so the originals must be kept. */
export function unfinishedFiles(outcomes: readonly ImportOutcome[]): Set<string> {
  return new Set(
    outcomes.flatMap((o) => {
      if (o.status === "failed") return [o.archive ?? o.file];
      return o.status === "empty" ? [o.file] : [];
    })
  );
}

async function importOne(
  context: ImportContext,
  file: ActivityFile,
  seenInBatch: Map<string, string>
): Promise<ImportOutcome> {
  const { store, layout, index, t, keepOriginal } = context;
  const format = activityFormat(file);
  if (!format) return { status: "failed", file: file.name, reason: t("import.unknown-format") };

  try {
    const activity =
      format === "fit"
        ? await parseFitActivity(file.bytes)
        : parseGpxActivity(decodeText(file.bytes), context.offsetAt ?? runtimeOffset);
    if (activity.type === undefined) {
      return { status: "not-running", file: file.name, sport: activity.sport };
    }

    const existing =
      seenInBatch.get(activity.sourceId) ?? index.findActivityBySource(activity.sourceId);
    if (existing !== undefined) return { status: "duplicate", file: file.name, path: existing };

    const wanted = activityNotePath(layout, activity.date, activityTitle(activity, t));
    const stem = wanted.slice(0, -".md".length);
    const originalName = keepOriginal ? `${stem.split("/").pop() ?? stem}.${format}` : undefined;
    const path = await createNote(
      store,
      wanted,
      withLoad(toActivityNote(activity, originalName), context.profile),
      withDailyLink(activityBody(activity, t), activity.date, context)
    );
    if (originalName !== undefined) {
      // createNote may have added a suffix; keep the original beside the note it ended up as.
      const finalStem = path.slice(0, -".md".length);
      const finalName = `${finalStem.split("/").pop() ?? finalStem}.${format}`;
      try {
        await store.writeBinary(`${finalStem}.${format}`, file.bytes);
      } catch (error) {
        // Left behind, the note would make a retry a duplicate, and the original would be lost.
        await store.trash(path);
        throw error;
      }
      if (finalName !== originalName) {
        await store.updateFrontmatter(path, (fm) => {
          fm.source_file = finalName;
        });
      }
    }
    seenInBatch.set(activity.sourceId, path);
    return { status: "imported", file: file.name, path };
  } catch (error) {
    return { status: "failed", file: file.name, reason: errorMessage(error) };
  }
}

function withLoad(note: ActivityNote, profile: RunnerProfile | undefined): ActivityNote {
  const load = loadFor(note, profile);
  return load === undefined ? note : { ...note, load };
}

function withDailyLink(body: string, date: string, context: ImportContext): string {
  const target = context.dailyNote?.(date);
  return target === undefined
    ? body
    : `${body.trimEnd()}\n\n${context.t("daily.link", { link: wikiLink(target) })}\n`;
}
