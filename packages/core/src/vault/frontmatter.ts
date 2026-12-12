import { type ClearPaceNote, noteSchema, OWNED_KEYS, SCHEMA_VERSION } from "./schema";

export type Frontmatter = Record<string, unknown>;

export type ParseFailure =
  | { reason: "not-clearpace" }
  | { reason: "unsupported-version"; version: unknown }
  | { reason: "invalid"; issues: string[] };

export type ParseResult = { ok: true; note: ClearPaceNote } | ({ ok: false } & ParseFailure);

/** Reads a note's frontmatter; keys the user added are ignored, never an error. */
export function parseFrontmatter(frontmatter: unknown): ParseResult {
  if (typeof frontmatter !== "object" || frontmatter === null || !("clearpace" in frontmatter)) {
    return { ok: false, reason: "not-clearpace" };
  }
  const version = (frontmatter as Frontmatter).clearpace;
  if (version !== SCHEMA_VERSION) {
    return { ok: false, reason: "unsupported-version", version };
  }
  const result = noteSchema.safeParse(frontmatter);
  if (!result.success) {
    return {
      ok: false,
      reason: "invalid",
      issues: result.error.issues.map(
        (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`
      ),
    };
  }
  return { ok: true, note: result.data };
}

/**
 * Writes a note's fields into existing frontmatter in place, as Obsidian's processFrontMatter
 * expects. Owned keys the note no longer has are removed; every other key and the body stay.
 */
export function applyFrontmatter(target: Frontmatter, note: ClearPaceNote): void {
  const values = note as Readonly<Record<string, unknown>>;
  for (const key of OWNED_KEYS[note.kind]) {
    const value = values[key];
    if (value === undefined) {
      delete target[key];
    } else {
      target[key] = value;
    }
  }
}
