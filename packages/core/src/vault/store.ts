import { applyFrontmatter, type Frontmatter, parseFrontmatter } from "./frontmatter";
import { uniquePath } from "./paths";
import { type ClearPaceNote, type NoteKind, OWNED_KEYS } from "./schema";

/**
 * Storage port: the core never touches files. The Obsidian plugin implements it with the
 * Vault API; tests use an in-memory fake.
 */
export interface Store {
  /** Markdown note paths under a folder, recursively; empty when the folder is missing. */
  list(folder: string): Promise<string[]>;
  /** Parsed frontmatter, or null when the note is missing or has none. */
  readFrontmatter(path: string): Promise<Frontmatter | null>;
  exists(path: string): Promise<boolean>;
  /** Creates a note with this body, creating parent folders. Fails if it exists. */
  create(path: string, body: string): Promise<void>;
  /** Writes a binary file (an original FIT or GPX), creating parent folders. Replaces it if present. */
  writeBinary(path: string, data: Uint8Array): Promise<void>;
  /** Moves a note to a path that must be free; links to it are updated where the host can. */
  rename(from: string, to: string): Promise<void>;
  /** The note's text after its frontmatter, or null when the note is missing. */
  readBody(path: string): Promise<string | null>;
  /** Moves a note to the trash the user chose in the host (system or vault trash). */
  trash(path: string): Promise<void>;
  /** Atomically edits frontmatter in place; the body is left untouched. */
  updateFrontmatter(path: string, edit: (frontmatter: Frontmatter) => void): Promise<void>;
}

/** Creates a note at a free path next to the wanted one and returns where it went. */
export async function createNote(
  store: Store,
  path: string,
  note: ClearPaceNote,
  body: string
): Promise<string> {
  const target = await uniquePath(path, (candidate) => store.exists(candidate));
  await store.create(target, body);
  await store.updateFrontmatter(target, (frontmatter) => applyFrontmatter(frontmatter, note));
  return target;
}

/** Moves a note next to the wanted path (" 2" added if taken) and returns where it went. */
export async function renameNote(store: Store, from: string, to: string): Promise<string> {
  if (from === to) return from;
  const target = await uniquePath(to, (candidate) => store.exists(candidate));
  await store.rename(from, target);
  return target;
}

/** Rewrites ClearPace's fields of an existing note; user keys and the body survive. */
export async function updateNote(store: Store, path: string, note: ClearPaceNote): Promise<void> {
  await store.updateFrontmatter(path, (frontmatter) => applyFrontmatter(frontmatter, note));
}

type NoteOf<K extends NoteKind> = Extract<ClearPaceNote, { kind: K }>;

/** Fields to change; `undefined` removes an optional field. */
export type NotePatch<K extends NoteKind> = {
  [P in Exclude<keyof NoteOf<K>, "clearpace" | "kind">]?: NoteOf<K>[P] | undefined;
};

/**
 * Changes only the given fields, so hand edits to every other field survive. The result is
 * validated before anything is written; a note that is not a valid `kind` note is refused.
 */
export async function patchNote<K extends NoteKind>(
  store: Store,
  path: string,
  kind: K,
  changes: NotePatch<K>
): Promise<NoteOf<K>> {
  let patched: NoteOf<K> | undefined;
  let failure = "";
  await store.updateFrontmatter(path, (frontmatter) => {
    const current = parseFrontmatter(frontmatter);
    if (!current.ok || current.note.kind !== kind) {
      failure = current.ok ? `is a ${current.note.kind} note` : `is not valid (${current.reason})`;
      return;
    }
    const next = parseFrontmatter({ ...current.note, ...changes });
    if (!next.ok) {
      failure = next.reason === "invalid" ? `would become invalid: ${next.issues.join("; ")}` : "";
      return;
    }
    const values = changes as Readonly<Record<string, unknown>>;
    for (const key of Object.keys(values).filter((k) => OWNED_KEYS[kind].includes(k))) {
      const value = values[key];
      if (value === undefined) delete frontmatter[key];
      else frontmatter[key] = value;
    }
    patched = next.note as NoteOf<K>;
  });
  if (!patched) throw new Error(`Cannot update ${path}: it ${failure || "could not be read"}.`);
  return patched;
}
