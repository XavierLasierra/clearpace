import { activityLoad, type RunnerProfile } from "../paces/load";
import type { NoteIndex } from "../vault/note-index";
import { type ActivityNote, isRun } from "../vault/schema";
import { patchNote, type Store } from "../vault/store";

/**
 * Load is extra: a run whose load cannot be worked out is still imported, without it. Strength
 * gets none, since heart-rate and pace load describe endurance work, not lifting.
 */
export function loadFor(
  note: ActivityNote,
  profile: RunnerProfile | undefined
): number | undefined {
  if (!profile || !isRun(note)) return undefined;
  try {
    const value = activityLoad(note, profile)?.value;
    return value !== undefined && Number.isFinite(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Adds the load to runs imported before the profile allowed one. A load already in a note stays:
 * it belongs to the profile of its day, or the runner wrote it. A note that cannot be written is
 * left for the next time.
 */
export async function fillMissingLoads(
  store: Store,
  index: NoteIndex,
  profile: RunnerProfile
): Promise<number> {
  let filled = 0;
  for (const [path, note] of index.activities()) {
    const load = note.load === undefined ? loadFor(note, profile) : undefined;
    if (load === undefined) continue;
    try {
      await patchNote(store, path, "activity", { load });
      filled += 1;
    } catch {
      continue;
    }
  }
  return filled;
}
