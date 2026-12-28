import {
  errorMessage,
  type NoteIndex,
  type TrainingContext,
  type TrainingState,
  trainingState,
} from "@clearpace/core";

export type IndexSnapshot =
  | { status: "loading" }
  | { status: "error"; message: string }
  | ({ status: "ready" } & TrainingState);

/** Observable summary of the note index for React's useSyncExternalStore. */
export class IndexState {
  private snapshot: IndexSnapshot = { status: "loading" };
  private index: NoteIndex | null = null;
  private day = "";
  private readonly listeners = new Set<() => void>();

  /** `today` gives the local date as YYYY-MM-DD; `context` the profile and kept alerts. */
  constructor(
    private readonly today: () => string,
    private readonly context: () => TrainingContext
  ) {}

  /** Recomputes from the last index, after settings such as kept alerts change. */
  refresh(): void {
    if (this.index && this.snapshot.status === "ready") this.ready(this.index);
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): IndexSnapshot => this.snapshot;

  /** Recomputes when the date has changed, so an open view moves on at midnight. */
  checkDay(): void {
    if (this.index && this.snapshot.status === "ready" && this.today() !== this.day) {
      this.ready(this.index);
    }
  }

  loading(): void {
    this.index = null;
    this.set({ status: "loading" });
  }

  failed(error: unknown): void {
    this.index = null;
    this.set({ status: "error", message: errorMessage(error) });
  }

  ready(index: NoteIndex): void {
    const today = this.today();
    this.index = index;
    this.day = today;
    this.set({ status: "ready", ...trainingState(index, today, this.context()) });
  }

  private set(snapshot: IndexSnapshot): void {
    this.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }
}
