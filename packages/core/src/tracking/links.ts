import type { ActivityNote, SessionNote } from "../vault/schema";

const MARKDOWN = ".md";

/** A note and its vault path, as the note index lists them. */
export type Entry<N> = readonly [path: string, note: N];

/** The notes links are read against. */
export interface LinkedNotes {
  readonly sessions: readonly Entry<SessionNote>[];
  readonly activities: readonly Entry<ActivityNote>[];
  /**
   * Whether any note in the vault answers to a link target (see linkTarget). A link counts as
   * gone, and is removed, only when this says no. Without it, no link is ever removed.
   */
  readonly noteExists?: (target: string) => boolean;
}

/** A vault path without its ".md", as links write it. */
export function stripMarkdown(path: string): string {
  return path.endsWith(MARKDOWN) ? path.slice(0, -MARKDOWN.length) : path;
}

/** Frontmatter link to a note by its full path, which Obsidian keeps up to date on rename. */
export function noteLink(path: string): string {
  return `[[${stripMarkdown(path)}]]`;
}

/** The note a link points to, as a path without ".md": "[[A/B|alias]]" reads "A/B". */
export function linkTarget(link: string): string {
  const inner = link.trim().replace(/^\[\[/, "").replace(/\]\]$/, "");
  const target = inner.split("|")[0]?.split("#")[0]?.trim() ?? "";
  return stripMarkdown(target);
}

/**
 * How a link on a note reads: "found" names the note; "held" means the note exists but is not
 * one the index knows (ambiguous name, not indexed yet, not valid), so it is left alone;
 * "gone" means no note answers to it. Links are only added or removed, never rewritten.
 */
type LinkState =
  | { readonly kind: "none" }
  | { readonly kind: "found"; readonly path: string }
  | { readonly kind: "held" }
  | { readonly kind: "gone" };

/**
 * Runs whose notes link to a session without being any session's main run, by session path.
 * They count toward the session next to its main run.
 */
export function linkedExtras(
  input: Pick<LinkedNotes, "sessions" | "activities">
): Map<string, Array<Entry<ActivityNote>>> {
  const links = linkReader(input);
  const mains = new Set(
    input.sessions.flatMap(([, session]) => {
      const link = links.activity(session.activity);
      return link.kind === "found" ? [link.path] : [];
    })
  );
  const extras = new Map<string, Array<Entry<ActivityNote>>>();
  for (const entry of input.activities) {
    const link = links.session(entry[1].session);
    if (link.kind !== "found" || mains.has(entry[0])) continue;
    append(extras, link.path, entry);
  }
  return extras;
}

/** Reads note links against the indexed sessions and activities. */
export function linkReader(input: LinkedNotes) {
  const exists = input.noteExists ?? (() => true);
  const read = <N>(entries: readonly Entry<N>[]) => {
    const find = resolver(entries);
    return (link: string | undefined): LinkState => {
      if (link === undefined) return { kind: "none" };
      const path = find(link);
      if (path !== undefined) return { kind: "found", path };
      return exists(linkTarget(link)) ? { kind: "held" } : { kind: "gone" };
    };
  };
  return { session: read(input.sessions), activity: read(input.activities) };
}

/** Finds the indexed note a link points to: by full path, or by file name when that is unique. */
function resolver<N>(entries: readonly Entry<N>[]): (link: string) => string | undefined {
  const byPath = new Map<string, string>();
  const byName = new Map<string, string | null>();
  for (const [path] of entries) {
    const stem = stripMarkdown(path);
    byPath.set(stem, path);
    const name = stem.slice(stem.lastIndexOf("/") + 1);
    byName.set(name, byName.has(name) ? null : path);
  }
  return (link) => {
    const target = linkTarget(link);
    return (
      byPath.get(target) ?? (target.includes("/") ? undefined : (byName.get(target) ?? undefined))
    );
  };
}

/** Adds a value to the list under a key, starting the list when there is none. */
export function append<V>(lists: Map<string, V[]>, key: string, value: V): void {
  const list = lists.get(key);
  if (list) list.push(value);
  else lists.set(key, [value]);
}
