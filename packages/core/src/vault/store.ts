import { applyFrontmatter, type Frontmatter } from "./frontmatter";
import { uniquePath } from "./paths";
import type { ClearPaceNote } from "./schema";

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

/** Rewrites ClearPace's fields of an existing note; user keys and the body survive. */
export async function updateNote(store: Store, path: string, note: ClearPaceNote): Promise<void> {
  await store.updateFrontmatter(path, (frontmatter) => applyFrontmatter(frontmatter, note));
}
