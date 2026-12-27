import { percent } from "../numbers";
import type { Translate, Vars } from "../i18n/translator";
import type { TrainingPaces } from "../paces/vdot";
import { HARD_SESSION_TYPES } from "../plans/methods";
import { type ActivityNote, isRun, isStrength, type SessionNote } from "../vault/schema";
import { doneTotal, type SessionRuns } from "./session-runs";

/** The runner's own limits; a check whose limit is missing is skipped. */
export interface IntensityLimits {
  readonly paces?: TrainingPaces;
  readonly hrThresholdBpm?: number;
}

/** Thresholds are in docs/plan-rules.md; change both together. */
export const INTENSITY = {
  /** An easy run this much faster than the easy range's fast end counts as too hard. */
  easyFasterShare: 0.05,
  /** A run within this share of threshold pace (or at threshold heart rate) counts as hard. */
  hardPaceShare: 0.03,
} as const;

const EASY_TYPES: ReadonlySet<SessionNote["type"]> = new Set(["easy", "recovery", "long"]);

const atThresholdHr = (run: ActivityNote, { hrThresholdBpm }: IntensityLimits): boolean =>
  hrThresholdBpm !== undefined && run.hr_avg_bpm !== undefined && run.hr_avg_bpm >= hrThresholdBpm;

/** A hard effort, whatever was planned. */
export function isHardRun(run: ActivityNote, limits: IntensityLimits): boolean {
  const threshold = limits.paces?.threshold_s_per_km;
  return (
    (threshold !== undefined &&
      run.pace_s_per_km !== undefined &&
      run.pace_s_per_km <= threshold * (1 + INTENSITY.hardPaceShare)) ||
    atThresholdHr(run, limits)
  );
}

/** An easy, recovery or long session whose main run was clearly faster or harder than easy. */
export function harderThanPlanned(
  session: Pick<SessionNote, "type">,
  run: ActivityNote,
  limits: IntensityLimits
): boolean {
  if (!EASY_TYPES.has(session.type)) return false;
  const fastEnd = limits.paces?.easy_s_per_km[1];
  return (
    (fastEnd !== undefined &&
      run.pace_s_per_km !== undefined &&
      run.pace_s_per_km < fastEnd * (1 - INTENSITY.easyFasterShare)) ||
    atThresholdHr(run, limits)
  );
}

/** Shares of the distance in easy sessions, 0 to 1; undefined without any distance. */
export interface IntensitySplit {
  readonly planned?: number;
  readonly done?: number;
}

interface SplitSession extends SessionRuns {
  readonly session: SessionNote;
  readonly harder?: boolean;
}

/**
 * How much of the running is easy, planned and done. Whole sessions count as easy or hard, warm-up
 * included, because activity notes keep no time per intensity. An easy session run too hard
 * counts as hard.
 */
export function intensitySplit(
  sessions: readonly SplitSession[],
  unplanned: ReadonlyArray<{ readonly activity: ActivityNote; readonly hard?: boolean }>
): IntensitySplit {
  const running = sessions.filter(({ session }) => !isStrength(session));
  const hardType = (s: SplitSession) => HARD_SESSION_TYPES.has(s.session.type);
  const planned = easyShare(
    running.map((s) => ({ distance_m: s.session.target_distance_m ?? 0, hard: hardType(s) }))
  );
  const done = easyShare([
    ...running
      .filter((s) => s.activity !== undefined && isRun(s.activity))
      .map((s) => ({
        distance_m: doneTotal(s)?.distance_m ?? 0,
        hard: hardType(s) || s.harder === true,
      })),
    ...unplanned
      .filter(({ activity }) => isRun(activity))
      .map(({ activity, hard }) => ({ distance_m: activity.distance_m, hard: hard === true })),
  ]);
  return {
    ...(planned === undefined ? {} : { planned }),
    ...(done === undefined ? {} : { done }),
  };
}

function easyShare(
  parts: ReadonlyArray<{ readonly distance_m: number; readonly hard: boolean }>
): number | undefined {
  const sum = (list: typeof parts) => list.reduce((total, part) => total + part.distance_m, 0);
  const total = sum(parts);
  return total > 0 ? sum(parts.filter((part) => !part.hard)) / total : undefined;
}

/** "Easy running 78%, planned 82%", or the half that is known; undefined without either. */
export function splitText({ planned, done }: IntensitySplit, t: Translate): string | undefined {
  const vars: Vars = { done: percent(done ?? 0), planned: percent(planned ?? 0) };
  if (done !== undefined) {
    return t(planned === undefined ? "intensity.done" : "intensity.split", vars);
  }
  return planned === undefined ? undefined : t("intensity.planned", vars);
}
