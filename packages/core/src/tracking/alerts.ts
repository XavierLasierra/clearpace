import type { MessageKey, Vars } from "../i18n/translator";
import type { TrainingPaces } from "../paces/vdot";
import { HARD_SESSION_TYPES } from "../plans/methods";
import { formatKm, metres } from "../units/units";
import { type ActivityNote, isRun, isStrength, type SessionNote } from "../vault/schema";
import { addDays, DAYS_PER_WEEK } from "./dates";
import type { Entry, MatchResult } from "./match";

/**
 * Drift alerts (TSK-009, D-016): explainable signals comparing what was run with the plan.
 * Thresholds and sources are in docs/plan-rules.md; change both together.
 */
export const ALERT_LEVELS = ["low", "medium", "high"] as const;
export type AlertLevel = (typeof ALERT_LEVELS)[number];

export type SignalKind = "spike" | "volume" | "ramp" | "intensity" | "missed" | "extra";

export interface AlertSignal {
  readonly kind: SignalKind;
  readonly level: AlertLevel;
  /** Message explaining the signal: t(key, vars). */
  readonly key: MessageKey;
  readonly vars: Vars;
}

export interface WeekAlert {
  readonly week_start: string;
  /** Undefined when no signal fired. */
  readonly level: AlertLevel | undefined;
  readonly signals: readonly AlertSignal[];
  /** Acute:chronic load ratio at the week's end, as information only; never raises a level. */
  readonly acwr?: number;
}

export interface AlertInput {
  readonly match: MatchResult;
  /** Every activity in the vault, for the 30-day and previous-week history. */
  readonly activities: readonly Entry<ActivityNote>[];
  /** From the runner's VDOT; without it, pace-based intensity checks are skipped. */
  readonly paces?: TrainingPaces;
  readonly hrThresholdBpm?: number;
  /** Local date: sessions from today on are not yet due, so they cannot fall short. */
  readonly today: string;
}

export const ALERTS = {
  spikeWindowDays: 30,
  spikeLow: 0.1,
  spikeMedium: 0.3,
  spikeHigh: 1,
  volumeLow: 0.2,
  volumeMedium: 0.4,
  rampLow: 0.3,
  rampMinPreviousWeek_m: 10_000,
  /** An easy run this much faster than the easy range's fast end counts as too hard. */
  easyFasterShare: 0.05,
  /** A run within this share of threshold pace (or at threshold heart rate) counts as hard. */
  hardPaceShare: 0.03,
  missedLow: 2,
  /** Under this share of the planned distance, two weeks in a row, is medium. */
  shortfallShare: 0.5,
  acwrAcuteDays: 7,
  acwrChronicDays: 28,
} as const;

const EASY_TYPES: ReadonlySet<SessionNote["type"]> = new Set(["easy", "recovery", "long"]);
const RATIO_DIGITS = 100;

/** The alert for the week starting on `weekStart` (a Monday), from the notes as they are. */
export function weekAlert(all: AlertInput, weekStart: string): WeekAlert {
  // Alerts read running only: strength never counts toward distance, load or missed runs.
  const input: AlertInput = {
    ...all,
    activities: all.activities.filter(([, a]) => isRun(a)),
    match: { ...all.match, sessions: all.match.sessions.filter((m) => !isStrength(m.session)) },
  };
  const end = addDays(weekStart, DAYS_PER_WEEK);
  const previousStart = addDays(weekStart, -DAYS_PER_WEEK);
  const inRange = (from: string, to: string) => (date: string) => date >= from && date < to;
  const thisWeek = inRange(weekStart, end);
  const lastWeek = inRange(previousStart, weekStart);

  const sessions = input.match.sessions.filter((m) => thisWeek(m.session.date));
  const previousSessions = input.match.sessions.filter((m) => lastWeek(m.session.date));
  const activities = input.activities.filter(([, w]) => thisWeek(w.date));
  const previousActivities = input.activities.filter(([, w]) => lastWeek(w.date));
  const planned = sum(sessions.map((m) => m.session.target_distance_m ?? 0));
  const actual = sum(activities.map(([, w]) => w.distance_m));
  const previousActual = sum(previousActivities.map(([, w]) => w.distance_m));
  const due = (m: MatchResult["sessions"][number]) => m.session.date < input.today;
  const planStart = input.match.sessions.reduce<string | undefined>(
    (first, m) => (first === undefined || m.session.date < first ? m.session.date : first),
    undefined
  );

  const signals: AlertSignal[] = [
    ...spikes(input.activities, activities),
    ...volume(planned, actual),
    ...ramp(previousActual, actual),
    ...intensity(input, sessions, activities),
    ...missed(sessions.filter(due), previousSessions.filter(due), actual, previousActual),
    ...extra(
      input.match.unclaimed,
      activities.filter(([, w]) => planStart !== undefined && w.date >= planStart)
    ),
  ];
  const acwr = acuteChronic(input.activities, end);
  return {
    week_start: weekStart,
    level: combine(signals),
    signals,
    ...(acwr === undefined ? {} : { acwr }),
  };
}

function spikes(
  all: readonly Entry<ActivityNote>[],
  week: readonly Entry<ActivityNote>[]
): AlertSignal[] {
  let worst: AlertSignal | undefined;
  let worstShare = 0;
  for (const [, run] of week) {
    const from = addDays(run.date, -ALERTS.spikeWindowDays);
    const longest = Math.max(
      0,
      ...all.filter(([, w]) => w.date >= from && w.date < run.date).map(([, w]) => w.distance_m)
    );
    if (longest === 0) continue;
    const share = run.distance_m / longest - 1;
    const level: AlertLevel | undefined =
      share > ALERTS.spikeHigh
        ? "high"
        : share > ALERTS.spikeMedium
          ? "medium"
          : share > ALERTS.spikeLow
            ? "low"
            : undefined;
    if (level && share > worstShare) {
      worstShare = share;
      worst = {
        kind: "spike",
        level,
        key: "alert.spike",
        vars: {
          date: run.date,
          distance: formatKm(metres(run.distance_m)),
          longest: formatKm(metres(longest)),
          percent: percent(share),
          days: ALERTS.spikeWindowDays,
        },
      };
    }
  }
  return worst ? [worst] : [];
}

function volume(planned: number, actual: number): AlertSignal[] {
  if (planned <= 0) return [];
  const over = actual / planned - 1;
  const level: AlertLevel | undefined =
    over > ALERTS.volumeMedium ? "medium" : over > ALERTS.volumeLow ? "low" : undefined;
  return level
    ? [
        {
          kind: "volume",
          level,
          key: "alert.volume",
          vars: {
            actual: formatKm(metres(actual)),
            planned: formatKm(metres(planned)),
            percent: percent(over),
          },
        },
      ]
    : [];
}

function ramp(previous: number, actual: number): AlertSignal[] {
  if (previous < ALERTS.rampMinPreviousWeek_m) return [];
  const rise = actual / previous - 1;
  return rise > ALERTS.rampLow
    ? [
        {
          kind: "ramp",
          level: "low",
          key: "alert.ramp",
          vars: {
            actual: formatKm(metres(actual)),
            previous: formatKm(metres(previous)),
            percent: percent(rise),
          },
        },
      ]
    : [];
}

function intensity(
  input: AlertInput,
  sessions: MatchResult["sessions"],
  activities: readonly Entry<ActivityNote>[]
): AlertSignal[] {
  const { paces, hrThresholdBpm } = input;
  const notes = new Map(input.activities);
  const tooHard = (run: ActivityNote): boolean => {
    const fastEnd = paces?.easy_s_per_km[1];
    const fasterThanEasy =
      fastEnd !== undefined &&
      run.pace_s_per_km !== undefined &&
      run.pace_s_per_km < fastEnd * (1 - ALERTS.easyFasterShare);
    const aboveThreshold =
      hrThresholdBpm !== undefined &&
      run.hr_avg_bpm !== undefined &&
      run.hr_avg_bpm >= hrThresholdBpm;
    return fasterThanEasy || aboveThreshold;
  };
  const isHard = (run: ActivityNote): boolean => {
    const threshold = paces?.threshold_s_per_km;
    return (
      (threshold !== undefined &&
        run.pace_s_per_km !== undefined &&
        run.pace_s_per_km <= threshold * (1 + ALERTS.hardPaceShare)) ||
      (hrThresholdBpm !== undefined &&
        run.hr_avg_bpm !== undefined &&
        run.hr_avg_bpm >= hrThresholdBpm)
    );
  };

  const flagged = new Set(
    sessions.flatMap((m) => {
      const run = m.activity === undefined ? undefined : notes.get(m.activity);
      return run !== undefined &&
        m.activity !== undefined &&
        EASY_TYPES.has(m.session.type) &&
        tooHard(run)
        ? [m.activity]
        : [];
    })
  );
  const easyTooHard = flagged.size;
  const plannedHard = sessions.filter((m) => HARD_SESSION_TYPES.has(m.session.type)).length;
  // A run already flagged as an easy run done too hard is not counted a second time.
  const doneHard = activities.filter(([path, w]) => !flagged.has(path) && isHard(w)).length;

  const result: AlertSignal[] = [];
  if (easyTooHard > 0) {
    result.push({
      kind: "intensity",
      level: easyTooHard >= 2 ? "medium" : "low",
      key: "alert.intensity.easy",
      vars: { count: easyTooHard },
    });
  }
  if (doneHard > plannedHard) {
    result.push({
      kind: "intensity",
      level: "medium",
      key: "alert.intensity.hard",
      vars: { done: doneHard, planned: plannedHard },
    });
  }
  return result;
}

function missed(
  sessions: MatchResult["sessions"],
  previousSessions: MatchResult["sessions"],
  actual: number,
  previousActual: number
): AlertSignal[] {
  const result: AlertSignal[] = [];
  const skipped = sessions.filter((m) => m.status === "skipped");
  const longMissed = skipped.some((m) => m.session.type === "long");
  if (skipped.length >= ALERTS.missedLow || longMissed) {
    result.push({
      kind: "missed",
      level: "low",
      key: longMissed ? "alert.missed.long" : "alert.missed",
      vars: { count: skipped.length },
    });
  }
  const planned = sum(sessions.map((m) => m.session.target_distance_m ?? 0));
  const previousPlanned = sum(previousSessions.map((m) => m.session.target_distance_m ?? 0));
  const short = (done: number, plan: number) => plan > 0 && done < plan * ALERTS.shortfallShare;
  if (short(actual, planned) && short(previousActual, previousPlanned)) {
    result.push({ kind: "missed", level: "medium", key: "alert.shortfall", vars: {} });
  }
  return result;
}

function extra(
  unplanned: readonly string[],
  activities: readonly Entry<ActivityNote>[]
): AlertSignal[] {
  const outside = new Set(unplanned);
  const count = activities.filter(([path]) => outside.has(path)).length;
  return count > 0 ? [{ kind: "extra", level: "low", key: "alert.extra", vars: { count } }] : [];
}

/** Highest signal level; medium signals of two different kinds together make a high alert. */
function combine(signals: readonly AlertSignal[]): AlertLevel | undefined {
  if (signals.length === 0) return undefined;
  const rank = (level: AlertLevel) => ALERT_LEVELS.indexOf(level);
  const top = signals.reduce(
    (best, s) => (rank(s.level) > rank(best) ? s.level : best),
    "low" as AlertLevel
  );
  const mediums = new Set(signals.filter((s) => s.level === "medium").map((s) => s.kind)).size;
  return top === "medium" && mediums >= 2 ? "high" : top;
}

/**
 * Last 7 days' load against the weekly average of the 21 days before them (uncoupled, so the
 * acute week is not part of its own baseline); undefined without loads.
 */
function acuteChronic(activities: readonly Entry<ActivityNote>[], end: string): number | undefined {
  const load = (fromDays: number, toDays: number) =>
    sum(
      activities
        .filter(([, w]) => w.date >= addDays(end, -fromDays) && w.date < addDays(end, -toDays))
        .map(([, w]) => w.load ?? 0)
    );
  const chronicWeeks = (ALERTS.acwrChronicDays - ALERTS.acwrAcuteDays) / ALERTS.acwrAcuteDays;
  const chronicWeekly = load(ALERTS.acwrChronicDays, ALERTS.acwrAcuteDays) / chronicWeeks;
  if (chronicWeekly <= 0) return undefined;
  const acute = load(ALERTS.acwrAcuteDays, 0);
  return Math.round((acute / chronicWeekly) * RATIO_DIGITS) / RATIO_DIGITS;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function percent(share: number): number {
  return Math.round(share * RATIO_DIGITS);
}
