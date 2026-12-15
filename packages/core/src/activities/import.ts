import type { Translate } from "../i18n/translator";
import { type RunnerProfile, activityLoad } from "../paces/load";
import type { NoteIndex } from "../vault/note-index";
import { type VaultLayout, activityNotePath } from "../vault/paths";
import { type ActivityNote, isRun } from "../vault/schema";
import { wikiLink } from "../vault/paths";
import { createNote, type Store } from "../vault/store";
import { type OffsetAt, runtimeOffset } from "./activity";
import { type ActivityFile, activityFormat, decodeText, expandArchives } from "./archive";
import { parseFitActivity } from "./fit";
import { parseGpxActivity } from "./gpx";
import { toActivityNote, activityBody, activityTitle } from "./activity-note";

export type ImportOutcome =
  | { status: "imported"; file: string; path: string }
  | { status: "duplicate"; file: string; path: string }
  | { status: "not-running"; file: string; sport: string }
  | { status: "failed"; file: string; reason: string };

export interface ImportContext {
  readonly store: Store;
  readonly layout: VaultLayout;
  readonly index: NoteIndex;
  readonly t: Translate;
  /** Copy the original file next to its note (D-002); off drops it after import (D-014). */
  readonly keepOriginal: boolean;
  readonly offsetAt?: OffsetAt;
  /** For the activity's training load (D-016); without it, no load is written. */
  readonly profile?: RunnerProfile;
  /** Link target of the daily note for a date, when the user keeps daily notes (TSK-011). */
  readonly dailyNote?: (date: string) => string | undefined;
}

/**
 * Imports activity files (FIT, GPX, or ZIPs of them) as activity notes. Each file gets one
 * outcome; a file already imported, here or in this batch, is reported as a duplicate.
 */
export async function importActivityFiles(
  context: ImportContext,
  files: readonly ActivityFile[]
): Promise<ImportOutcome[]> {
  const seenInBatch = new Map<string, string>();
  const outcomes: ImportOutcome[] = [];
  let expanded: ActivityFile[];
  try {
    expanded = expandArchives(files);
  } catch (error) {
    return files.map((file) => ({ status: "failed", file: file.name, reason: message(error) }));
  }
  for (const file of expanded) {
    outcomes.push(await importOne(context, file, seenInBatch));
  }
  return outcomes;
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
      await store.writeBinary(`${finalStem}.${format}`, file.bytes);
      if (finalName !== originalName) {
        await store.updateFrontmatter(path, (fm) => {
          fm.source_file = finalName;
        });
      }
    }
    seenInBatch.set(activity.sourceId, path);
    return { status: "imported", file: file.name, path };
  } catch (error) {
    return { status: "failed", file: file.name, reason: message(error) };
  }
}

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Load is extra: a run whose load cannot be worked out is still imported, without it. Strength
 * gets none, since heart-rate and pace load describe endurance work, not lifting.
 */
function withLoad(note: ActivityNote, profile: RunnerProfile | undefined): ActivityNote {
  if (!profile || !isRun(note)) return note;
  try {
    const load = activityLoad(note, profile);
    return load && Number.isFinite(load.value) ? { ...note, load: load.value } : note;
  } catch {
    return note;
  }
}

function withDailyLink(body: string, date: string, context: ImportContext): string {
  const target = context.dailyNote?.(date);
  return target === undefined
    ? body
    : `${body.trimEnd()}\n\n${context.t("daily.link", { link: wikiLink(target) })}\n`;
}
