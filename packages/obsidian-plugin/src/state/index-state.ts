import {
  activePlanIds,
  type CurrentWeek,
  currentWeek,
  type MatchInput,
  matchWorkouts,
  type NoteIndex,
  type Skipped,
} from "@clearpace/core";

export type IndexSnapshot =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      plans: number;
      sessions: number;
      workouts: number;
      problems: readonly Skipped[];
      /** This week of the next race's plan; undefined when no plan is active. */
      week: CurrentWeek | undefined;
    };

/** Observable summary of the note index for React's useSyncExternalStore. */
export class IndexState {
  private snapshot: IndexSnapshot = { status: "loading" };
  private index: NoteIndex | null = null;
  private day = "";
  private readonly listeners = new Set<() => void>();

  /** `today` gives the local date as YYYY-MM-DD. */
  constructor(private readonly today: () => string) {}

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
    this.set({ status: "error", message: error instanceof Error ? error.message : String(error) });
  }

  ready(index: NoteIndex): void {
    const plans = index.plans();
    const today = this.today();
    this.index = index;
    this.day = today;
    // Matching here only reads: the view shows the up-to-date status before it is written.
    const input: MatchInput = {
      sessions: index.sessions(),
      workouts: index.workouts(),
      planIds: activePlanIds(
        plans.map(([, plan]) => plan),
        today
      ),
      today,
    };
    this.set({
      status: "ready",
      plans: plans.length,
      sessions: input.sessions.length,
      workouts: input.workouts.length,
      problems: index.problems(),
      week: currentWeek(plans, input, matchWorkouts(input)),
    });
  }

  private set(snapshot: IndexSnapshot): void {
    this.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }
}
