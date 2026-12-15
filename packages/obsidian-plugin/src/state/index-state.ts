import {
  ALERT_LEVELS,
  type AlertLevel,
  checkPlanNotes,
  type RuleFinding,
  activePlanIds,
  addDays,
  type RunnerProfile,
  trainingPaces,
  type WeekAlert,
  weekAlert,
  weekStart,
  type CurrentWeek,
  currentWeek,
  type MatchInput,
  matchActivities,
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
      activities: number;
      problems: readonly Skipped[];
      /** This week of the next race's plan; undefined when no plan is active. */
      week: CurrentWeek | undefined;
      /** Safety-rule findings for that plan's notes as they stand (TSK-027). */
      findings: ReadonlyArray<RuleFinding & { readonly week_start: string }>;
      /** Last week's and this week's alerts that fired and were not kept, newest first. */
      alerts: ReadonlyArray<ShownAlert>;
    };

export type ShownAlert = WeekAlert & { readonly level: AlertLevel; readonly id: string };

export interface AlertContext {
  readonly profile: RunnerProfile;
  readonly hrThresholdBpm?: number;
  /** Ids of alerts the user chose to keep the plan for. */
  readonly kept: readonly string[];
}

const DAYS_PER_WEEK = 7;

/** Observable summary of the note index for React's useSyncExternalStore. */
export class IndexState {
  private snapshot: IndexSnapshot = { status: "loading" };
  private index: NoteIndex | null = null;
  private day = "";
  private readonly listeners = new Set<() => void>();

  /** `today` gives the local date as YYYY-MM-DD; `context` the profile and kept alerts. */
  constructor(
    private readonly today: () => string,
    private readonly context: () => AlertContext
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
      activities: index.activities(),
      planIds: activePlanIds(
        plans.map(([, plan]) => plan),
        today
      ),
      today,
    };
    const match = matchActivities(input);
    const week = currentWeek(plans, input, match);
    this.set({
      status: "ready",
      plans: plans.length,
      sessions: input.sessions.length,
      activities: input.activities.length,
      problems: index.problems(),
      week,
      alerts: week ? this.alerts(week.plan.id, input, match, today) : [],
      findings: week
        ? checkPlanNotes(
            week.plan,
            input.sessions.map(([, s]) => s)
          )
        : [],
    });
  }

  private alerts(
    planId: string,
    input: MatchInput,
    match: ReturnType<typeof matchActivities>,
    today: string
  ): ShownAlert[] {
    const { profile, hrThresholdBpm, kept } = this.context();
    const paces = profile.vdot === undefined ? undefined : trainingPaces(profile.vdot).value;
    const planMatch = {
      ...match,
      sessions: match.sessions.filter((m) => m.session.plan === planId),
    };
    const rank = (level: string) => ALERT_LEVELS.indexOf(level as AlertLevel);
    const thisWeek = weekStart(today);
    return [thisWeek, addDays(thisWeek, -DAYS_PER_WEEK)].flatMap((start): ShownAlert[] => {
      const alert = weekAlert(
        {
          match: planMatch,
          activities: input.activities,
          ...(paces ? { paces } : {}),
          ...(hrThresholdBpm ? { hrThresholdBpm } : {}),
          today,
        },
        start
      );
      if (alert.level === undefined) return [];
      // Kept up to some level: hidden until the week's alert rises above that level.
      const prefix = `${planId}:${start}:`;
      const keptLevel = Math.max(
        -1,
        ...kept.filter((id) => id.startsWith(prefix)).map((id) => rank(id.slice(prefix.length)))
      );
      if (rank(alert.level) <= keptLevel) return [];
      return [{ ...alert, level: alert.level, id: `${prefix}${alert.level}` }];
    });
  }

  private set(snapshot: IndexSnapshot): void {
    this.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }
}
