import type { Frontmatter } from "../vault/frontmatter";
import type { Store } from "../vault/store";

interface MemoryNote {
  frontmatter: Frontmatter | null;
  body: string;
}

/** In-memory Store for tests; deep-copies frontmatter like a real file round-trip would. */
export class MemoryStore implements Store {
  readonly notes = new Map<string, MemoryNote>();
  readonly binaries = new Map<string, Uint8Array>();

  seed(path: string, frontmatter: Frontmatter | null, body = ""): this {
    this.notes.set(path, { frontmatter: clone(frontmatter), body });
    return this;
  }

  list(folder: string): Promise<string[]> {
    const prefix = folder === "" ? "" : `${folder}/`;
    return Promise.resolve(
      [...this.notes.keys()].filter((path) => path.startsWith(prefix) && path.endsWith(".md"))
    );
  }

  readFrontmatter(path: string): Promise<Frontmatter | null> {
    return Promise.resolve(clone(this.notes.get(path)?.frontmatter ?? null));
  }

  exists(path: string): Promise<boolean> {
    return Promise.resolve(this.notes.has(path) || this.binaries.has(path));
  }

  writeBinary(path: string, data: Uint8Array): Promise<void> {
    this.binaries.set(path, data.slice());
    return Promise.resolve();
  }

  create(path: string, body: string): Promise<void> {
    if (this.notes.has(path)) return Promise.reject(new Error(`Exists: ${path}`));
    this.notes.set(path, { frontmatter: null, body });
    return Promise.resolve();
  }

  rename(from: string, to: string): Promise<void> {
    const note = this.notes.get(from);
    if (!note) return Promise.reject(new Error(`Missing: ${from}`));
    if (this.notes.has(to)) return Promise.reject(new Error(`Exists: ${to}`));
    this.notes.delete(from);
    this.notes.set(to, note);
    return Promise.resolve();
  }

  readBody(path: string): Promise<string | null> {
    return Promise.resolve(this.notes.get(path)?.body ?? null);
  }

  trash(path: string): Promise<void> {
    if (!this.notes.delete(path)) return Promise.reject(new Error(`Missing: ${path}`));
    return Promise.resolve();
  }

  updateFrontmatter(path: string, edit: (frontmatter: Frontmatter) => void): Promise<void> {
    const note = this.notes.get(path);
    if (!note) return Promise.reject(new Error(`Missing: ${path}`));
    const frontmatter = clone(note.frontmatter ?? {});
    edit(frontmatter);
    note.frontmatter = frontmatter;
    return Promise.resolve();
  }
}

/** Copies a value the way a frontmatter write and read would: JSON-compatible data only. */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
