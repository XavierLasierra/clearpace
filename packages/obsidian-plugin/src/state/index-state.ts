import type { NoteIndex, Skipped } from "@clearpace/core";

export type IndexSnapshot =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      plans: number;
      sessions: number;
      workouts: number;
      problems: readonly Skipped[];
    };

/** Observable summary of the note index for React's useSyncExternalStore. */
export class IndexState {
  private snapshot: IndexSnapshot = { status: "loading" };
  private readonly listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): IndexSnapshot => this.snapshot;

  loading(): void {
    this.set({ status: "loading" });
  }

  failed(error: unknown): void {
    this.set({ status: "error", message: error instanceof Error ? error.message : String(error) });
  }

  ready(index: NoteIndex): void {
    this.set({
      status: "ready",
      plans: index.plans().length,
      sessions: index.sessions().length,
      workouts: index.workouts().length,
      problems: index.problems(),
    });
  }

  private set(snapshot: IndexSnapshot): void {
    this.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }
}
