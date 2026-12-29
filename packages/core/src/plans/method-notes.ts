import type { Translate } from "../i18n/translator";
import { joinPath, safeFileName, type VaultLayout } from "../vault/paths";
import type { Store } from "../vault/store";

/**
 * Notes explaining each method, the safety rules and the disclaimer. They are copied into the
 * vault in the runner's language with a plan, never overwritten, so the user can edit them.
 * Their texts are in i18n/method-notes.
 */
export const METHOD_NOTE_IDS = [
  "fitness-score",
  "polarized",
  "pyramidal",
  "block",
  "strength",
  "safety",
  "disclaimer",
] as const;
export type MethodNoteId = (typeof METHOD_NOTE_IDS)[number];

export interface MethodNote {
  /** Note name, also the wikilink target. */
  readonly title: string;
  readonly body: string;
}

const METHODS_FOLDER = "Methods";

export function methodNote(id: MethodNoteId, t: Translate): MethodNote {
  return {
    title: t(`method-note.${id}.title`),
    body: t(`method-note.${id}.body`, { disclaimer: methodNoteLink("disclaimer", t) }),
  };
}

export function methodNotePath(layout: VaultLayout, id: MethodNoteId, t: Translate): string {
  const title = t(`method-note.${id}.title`);
  return joinPath(layout.root, METHODS_FOLDER, `${safeFileName(title)}.md`);
}

/** The wikilink to a method note, e.g. "[[ClearPace - Fitness score paces]]". */
export function methodNoteLink(id: MethodNoteId, t: Translate): string {
  return `[[${t(`method-note.${id}.title`)}]]`;
}

/**
 * Copies the method notes that are not in the vault yet; an existing note is left as it is.
 * A note that cannot be written is skipped: the links still work once it exists.
 */
export async function writeMethodNotes(
  store: Store,
  layout: VaultLayout,
  t: Translate
): Promise<number> {
  let created = 0;
  for (const id of METHOD_NOTE_IDS) {
    const path = methodNotePath(layout, id, t);
    try {
      if (await store.exists(path)) continue;
      await store.create(path, methodNote(id, t).body);
      created++;
    } catch {
      // Another write got there first, or the folder is blocked; the plan does not depend on it.
    }
  }
  return created;
}
