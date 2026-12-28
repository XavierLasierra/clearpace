import type { Translate } from "../i18n/translator";
import type { RunnerProfile } from "../paces/load";
import { trainingPaces } from "../paces/vdot";
import { ruleFindingMessage } from "../plans/rule-messages";
import type { RuleFinding } from "../plans/rules";
import type { CalendarEntry, CalendarWeek, SessionEntry } from "../tracking/calendar";
import { isSession } from "../tracking/calendar";
import { doneTotal } from "../tracking/session-runs";
import { shownStatus } from "../tracking/session-status";
import type { ShownAlert } from "../tracking/training-state";
import { formatPaceRange, type PaceRange } from "../units/pace-range";
import {
  formatDuration,
  formatPace,
  METRES_PER_KM,
  metres,
  paceOf,
  seconds,
  secondsPerKm,
} from "../units/units";
import type { VaultLayout } from "../vault/paths";
import type { ActivityNote, PlanNote, SessionNote } from "../vault/schema";
import { isRepeat, type Step, type WorkoutItem } from "../workouts/workout";

/** What the runner lets an AI app see. */
export interface ShareSettings {
  readonly heartRate: boolean;
  /** Completed runs, and everything worked out from them. */
  readonly runs: boolean;
}

/**
 * The privacy filter: everything an AI app reads is built here, field by field. A new note field
 * stays private until a line here sends it. Never sent: GPS, original files, recording ids, note
 * text and paths outside the ClearPace folder.
 */
export class ShareFilter {
  constructor(
    private readonly share: ShareSettings,
    private readonly layout: VaultLayout,
    private readonly t: Translate
  ) {}

  /** How the tools name a session: its path inside the ClearPace folder, without ".md". */
  sessionId(path: string): string {
    const { root } = this.layout;
    const inside = root !== "" && path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path;
    return inside.replace(/\.md$/, "");
  }

  sessionPath(id: string): string {
    const { root } = this.layout;
    return `${root === "" ? "" : `${root}/`}${id.replace(/\.md$/, "")}.md`;
  }

  fitness(profile: RunnerProfile) {
    const { vdot, hr_rest_bpm, hr_threshold_bpm } = profile;
    const heartRate = this.share.heartRate
      ? { resting_heart_rate: hr_rest_bpm, threshold_heart_rate: hr_threshold_bpm }
      : {};
    if (vdot === undefined) return { fitness_score: null, ...heartRate };
    const paces = trainingPaces(vdot).value;
    const pace = (value: number) => formatPace(secondsPerKm(value));
    const [slow, fast] = paces.easy_s_per_km;
    return {
      fitness_score: oneDecimal(vdot),
      training_paces: {
        easy: formatPaceRange([fast, slow]),
        marathon: pace(paces.marathon_s_per_km),
        threshold: pace(paces.threshold_s_per_km),
        interval: pace(paces.interval_s_per_km),
        repetition: pace(paces.repetition_s_per_km),
      },
      ...heartRate,
    };
  }

  plan(plan: PlanNote, active: boolean) {
    return {
      id: plan.id,
      name: plan.name,
      race_distance: plan.race_distance,
      race_date: plan.race_date,
      goal_time: plan.goal_time_s === undefined ? undefined : duration(plan.goal_time_s),
      method: plan.method,
      active,
      can_recalculate: plan.authored === "generated",
      run_days: plan.run_days,
      long_day: plan.long_day,
      hard_days: plan.hard_days,
      strength_days: plan.strength_days,
    };
  }

  week({ volume, entries }: CalendarWeek, withSteps: boolean) {
    const runs = this.share.runs;
    return {
      week_start: volume.week_start,
      planned_km: km(volume.planned_distance_m),
      ...(runs ? { done_km: km(volume.actual_distance_m) } : {}),
      sessions: entries.filter(isSession).map((entry) => this.sessionEntry(entry, withSteps)),
      ...(runs ? { runs_outside_plan: entries.flatMap((entry) => this.unplanned(entry)) } : {}),
    };
  }

  private unplanned(entry: CalendarEntry) {
    return isSession(entry) ? [] : [this.run(entry.activity)];
  }

  sessionEntry(entry: SessionEntry, withSteps: boolean) {
    const session = this.session(entry.path, entry.session, withSteps);
    // Whether a session was run comes from its runs; that the runner skipped it is the plan's.
    if (!this.share.runs) {
      return entry.session.skipped_by === "user" ? { ...session, status: "skipped" } : session;
    }
    const done = doneTotal(entry);
    return {
      ...session,
      status: shownStatus({ status: entry.status, session: entry.session }),
      ...(done
        ? {
            done: {
              ...amounts(done),
              ...(entry.harder ? { harder_than_planned: true } : {}),
            },
          }
        : {}),
    };
  }

  /** The planned side of a session, with nothing about how it went. */
  session(path: string, session: SessionNote, withSteps: boolean) {
    const { target_pace_min_s_per_km: fast, target_pace_max_s_per_km: slow } = session;
    return {
      session: this.sessionId(path),
      date: session.date,
      type: session.type,
      title: session.title,
      time_of_day: session.slot,
      distance_km:
        session.target_distance_m === undefined ? undefined : km(session.target_distance_m),
      duration:
        session.target_duration_s === undefined ? undefined : duration(session.target_duration_s),
      pace: paceRange(fast, slow),
      ...(session.steps === undefined
        ? {}
        : withSteps
          ? { steps: this.steps(session.steps) }
          : { has_steps: true }),
    };
  }

  private steps(items: readonly WorkoutItem[]) {
    return items.map((item) =>
      isRepeat(item)
        ? { repeat: item.repeat, steps: item.steps.map((step) => this.step(step)) }
        : this.step(item)
    );
  }

  private step(step: Step) {
    const targetsHeartRate = step.hr_min_bpm !== undefined;
    return {
      kind: step.kind,
      distance_m: step.distance_m,
      duration_s: step.duration_s,
      pace_min_s_per_km: step.pace_min_s_per_km,
      pace_max_s_per_km: step.pace_max_s_per_km,
      ...(targetsHeartRate && this.share.heartRate
        ? { hr_min_bpm: step.hr_min_bpm, hr_max_bpm: step.hr_max_bpm }
        : {}),
      // Said, not hidden: rewriting the steps without knowing would drop the target.
      ...(targetsHeartRate && !this.share.heartRate ? { heart_rate_target: "not shared" } : {}),
      note: step.note,
    };
  }

  run(activity: ActivityNote) {
    return {
      date: activity.date,
      start_time: activity.start?.slice(TIME_START, TIME_END),
      sport: activity.sport ?? "run",
      ...amounts(activity),
      laps: activity.laps,
      structure: activity.structure,
      ...(this.share.heartRate
        ? {
            average_heart_rate: activity.hr_avg_bpm,
            max_heart_rate: activity.hr_max_bpm,
            // Usually worked out from heart rate, so it goes with it.
            training_load: activity.load,
          }
        : {}),
    };
  }

  alert(alert: ShownAlert) {
    return {
      week_start: alert.week_start,
      level: alert.level,
      reasons: alert.signals.map((signal) => this.t(signal.key, signal.vars)),
    };
  }

  finding(finding: RuleFinding & { readonly week_start?: string }) {
    const { level, reason } = ruleFindingMessage(finding);
    return {
      ...(finding.week_start === undefined
        ? { week: finding.week }
        : { week_start: finding.week_start }),
      warning: this.t("rule.message", {
        level: this.t(level.key, level.vars),
        reason: this.t(reason.key, reason.vars),
      }),
    };
  }
}

/** "HH:MM" inside a local ISO date and time. */
const TIME_START = 11;
const TIME_END = 16;

const oneDecimal = (value: number): number => Math.round(value * 10) / 10;

export const km = (distance_m: number): number =>
  Math.round((distance_m / METRES_PER_KM) * 100) / 100;

const duration = (value: number): string => formatDuration(seconds(value));

export function paceRange(fast?: number, slow?: number): string | undefined {
  const [from, to] = [fast ?? slow, slow ?? fast];
  return from === undefined || to === undefined
    ? undefined
    : formatPaceRange([from, to] satisfies PaceRange);
}

function amounts({ distance_m, duration_s }: Pick<ActivityNote, "distance_m" | "duration_s">) {
  const pace = paceOf(metres(distance_m), seconds(duration_s));
  return {
    distance_km: km(distance_m),
    duration: duration(duration_s),
    pace: pace === undefined ? undefined : formatPace(pace),
  };
}
