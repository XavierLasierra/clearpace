import { type ParseFailure, parseFrontmatter } from "./frontmatter";
import type { ActivityNote, ClearPaceNote, PlanNote, SessionNote, WorkoutNote } from "./schema";
import type { Store } from "./store";

export interface Skipped {
  readonly path: string;
  readonly failure:
    | Exclude<ParseFailure, { reason: "not-clearpace" }>
    /** A second note of the same recording, such as a sync tool's conflict copy. */
    | { readonly reason: "duplicate"; readonly of: string };
}

/**
 * In-memory index of ClearPace notes, rebuilt from the files at any time. It is a
 * cache: losing it loses nothing.
 */
export class NoteIndex {
  private readonly notes = new Map<string, ClearPaceNote>();
  private readonly skipped = new Map<string, Skipped>();

  constructor(
    private readonly store: Store,
    private readonly root: string
  ) {}

  /** Re-reads every note under the root. */
  async rebuild(): Promise<void> {
    this.notes.clear();
    this.skipped.clear();
    const paths = await this.store.list(this.root);
    await Promise.all(paths.map((path) => this.refresh(path)));
  }

  /** Re-reads one note after it changed; drops it when it is gone or no longer ClearPace's. */
  async refresh(path: string): Promise<void> {
    if (!this.contains(path)) return;
    const frontmatter = await this.store.readFrontmatter(path);
    this.notes.delete(path);
    this.skipped.delete(path);
    const result = parseFrontmatter(frontmatter);
    if (result.ok) {
      this.notes.set(path, result.note);
    } else if (result.reason !== "not-clearpace") {
      this.skipped.set(path, { path, failure: result });
    }
  }

  remove(path: string): void {
    this.notes.delete(path);
    this.skipped.delete(path);
  }

  async rename(from: string, to: string): Promise<void> {
    this.remove(from);
    await this.refresh(to);
  }

  /** True for paths inside the root folder. */
  contains(path: string): boolean {
    return this.root === "" || path.startsWith(`${this.root}/`);
  }

  get size(): number {
    return this.notes.size;
  }

  get(path: string): ClearPaceNote | undefined {
    return this.notes.get(path);
  }

  /** ClearPace notes left out of the training data, with the reason for the UI to show. */
  problems(): Skipped[] {
    return [...this.skipped.values(), ...this.byRecording().copies].sort((a, b) =>
      a.path.localeCompare(b.path)
    );
  }

  /** Path of the activity imported from this recording, if any. */
  findActivityBySource(sourceId: string): string | undefined {
    for (const [path, note] of this.notes) {
      if (note.kind === "activity" && note.source_id === sourceId) return path;
    }
    return undefined;
  }

  plans(): Array<[string, PlanNote]> {
    return this.ofKind("plan");
  }

  sessions(planId?: string): Array<[string, SessionNote]> {
    return this.ofKind("session")
      .filter(([, session]) => planId === undefined || session.plan === planId)
      .sort(([, a], [, b]) => a.date.localeCompare(b.date));
  }

  /** One note per recording, so a run with two notes counts once. */
  activities(): Array<[string, ActivityNote]> {
    return this.byRecording().kept.sort(([, a], [, b]) => a.date.localeCompare(b.date));
  }

  workouts(): Array<[string, WorkoutNote]> {
    return this.ofKind("workout").sort(([, a], [, b]) => a.name.localeCompare(b.name));
  }

  /** Keeps the note linked to a session, else the one with the shortest path: copies add a suffix. */
  private byRecording(): { kept: Array<[string, ActivityNote]>; copies: Skipped[] } {
    const kept = new Map<string, [string, ActivityNote]>();
    const copies: Skipped[] = [];
    const ordered = this.ofKind("activity").sort(
      ([aPath, a], [bPath, b]) =>
        Number(b.session !== undefined) - Number(a.session !== undefined) ||
        aPath.length - bPath.length ||
        aPath.localeCompare(bPath)
    );
    for (const [path, note] of ordered) {
      const original = kept.get(note.source_id);
      if (original === undefined) kept.set(note.source_id, [path, note]);
      else copies.push({ path, failure: { reason: "duplicate", of: original[0] } });
    }
    return { kept: [...kept.values()], copies };
  }

  private ofKind<K extends ClearPaceNote["kind"]>(
    kind: K
  ): Array<[string, Extract<ClearPaceNote, { kind: K }>]> {
    const result: Array<[string, Extract<ClearPaceNote, { kind: K }>]> = [];
    for (const [path, note] of this.notes) {
      if (note.kind === kind) result.push([path, note as Extract<ClearPaceNote, { kind: K }>]);
    }
    return result;
  }
}
