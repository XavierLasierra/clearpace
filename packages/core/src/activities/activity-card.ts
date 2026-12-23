import {
  formatDuration,
  formatKm,
  formatPace,
  METRES_PER_KM,
  metres,
  seconds,
  secondsPerKm,
} from "../units/units";
import { formatPaceRange, type PaceRange } from "../units/pace-range";
import type { CardBlock } from "../vault/card-block";
import { type ActivityNote, isRun, type SessionNote } from "../vault/schema";
import type { LapSummary } from "./activity";
import { type ActivityProfile, activityProfile, type ProfileOptions } from "./activity-profile";
import type { ActivityStreams } from "./streams";
import { workLaps } from "./structure";

/** Name of the fenced code block that shows the card at the top of an activity note. */
export const ACTIVITY_CARD_BLOCK = "clearpace-activity";

/**
 * The block's one line. Obsidian skips empty code blocks in Live Preview, so the block needs
 * content; without the plugin this line says what the block is for.
 */
export const ACTIVITY_CARD_TEXT = "ClearPace activity card";

export const ACTIVITY_CARD: CardBlock = { name: ACTIVITY_CARD_BLOCK, text: ACTIVITY_CARD_TEXT };

/** A pace this close to the target range still counts as on target. */
export const PACE_TOLERANCE_S_PER_KM = 5;

/**
 * Sessions run at one effort from start to finish, so their average pace says whether they hit
 * the target. Intervals, tempo and threshold runs include warm-ups or recoveries; their laps
 * show it instead.
 */
const CONTINUOUS_TYPES: ReadonlySet<SessionNote["type"]> = new Set([
  "easy",
  "recovery",
  "long",
  "steady",
  "race",
]);

const MIN_CHART_LAPS = 2;
/** The chart starts this far below the slowest lap or target, so differences between laps show. */
const CHART_FLOOR_SHARE = 0.8;

export type PaceVerdict = "on-target" | "faster" | "slower";

export interface CardPlan {
  readonly title: string;
  readonly status: SessionNote["status"];
  readonly targetDistance?: string;
  readonly targetTime?: string;
  /** "4:10–4:20 /km", or one pace when the range is a single value. */
  readonly targetPace?: string;
  /** Average pace against the target, only for sessions run at one effort throughout. */
  readonly paceVerdict?: PaceVerdict;
}

export interface LapBar {
  /** Share of the run's distance, 0 to 1: the bar's width. */
  readonly share: number;
  /** Metres per second: the bar's height, so faster laps stand taller. */
  readonly speed: number;
  readonly distance: string;
  readonly pace: string;
  /** True when the lap counts against the target and was run at it. */
  readonly onTarget: boolean;
}

export interface LapChart {
  readonly bars: readonly LapBar[];
  /** Speed at the bottom of the chart, below the slowest lap and the target band. */
  readonly minSpeed: number;
  readonly maxSpeed: number;
  /** Target pace range in metres per second, slow end first. */
  readonly band?: readonly [number, number];
  /**
   * How the laps were held against the target: "fast" counts only the work laps of an interval,
   * tempo or threshold session; "all" counts every lap. Undefined without a target pace.
   */
  readonly target?: {
    readonly laps: "fast" | "all";
    readonly onTarget: number;
    readonly of: number;
  };
}

export interface ActivityCard {
  /** Undefined for a run outside the plan. */
  readonly plan?: CardPlan;
  readonly distance: string;
  readonly time: string;
  readonly pace?: string;
  readonly hr?: number;
  /** Undefined without at least two laps. */
  readonly laps?: LapChart;
  /** Charts along the run; undefined without per-second records. */
  readonly profile?: ActivityProfile;
  /** A strength workout: time and heart rate only, no distance, pace, laps or charts. */
  readonly strength?: true;
}

/** What a runner needs at a glance: planned against done, and the laps against the target. */
export function activityCard(
  activity: ActivityNote,
  laps: readonly LapSummary[] | undefined,
  session: SessionNote | undefined,
  detail?: { readonly streams: ActivityStreams | undefined } & ProfileOptions
): ActivityCard {
  if (!isRun(activity)) {
    return {
      ...(session ? { plan: cardPlan(activity, session, undefined) } : {}),
      distance: "",
      time: formatDuration(seconds(activity.duration_s)),
      ...(activity.hr_avg_bpm === undefined ? {} : { hr: activity.hr_avg_bpm }),
      strength: true,
    };
  }
  const profile = detail?.streams ? activityProfile(detail.streams, detail) : undefined;
  const range = session ? sessionPaceRange(session) : undefined;
  const lapChart = laps
    ? chart(laps, range, session !== undefined && CONTINUOUS_TYPES.has(session.type))
    : undefined;
  return {
    ...(session ? { plan: cardPlan(activity, session, range) } : {}),
    distance: formatKm(metres(activity.distance_m)),
    time: formatDuration(seconds(activity.duration_s)),
    ...(activity.pace_s_per_km === undefined
      ? {}
      : { pace: formatPace(secondsPerKm(activity.pace_s_per_km)) }),
    ...(activity.hr_avg_bpm === undefined ? {} : { hr: activity.hr_avg_bpm }),
    ...(lapChart ? { laps: lapChart } : {}),
    ...(profile ? { profile } : {}),
  };
}

/**
 * The session as a warm-up or cool-down shows it: named, but without targets, because they are
 * meant for the main run.
 */
export function withoutTargets(session: SessionNote): SessionNote {
  const {
    target_distance_m: _distance,
    target_duration_s: _duration,
    target_pace_min_s_per_km: _paceMin,
    target_pace_max_s_per_km: _paceMax,
    ...rest
  } = session;
  return rest;
}

/** Fastest and slowest target pace in seconds per km, when the session sets one. */
export function sessionPaceRange(session: SessionNote): PaceRange | undefined {
  const fast = session.target_pace_min_s_per_km ?? session.target_pace_max_s_per_km;
  const slow = session.target_pace_max_s_per_km ?? session.target_pace_min_s_per_km;
  return fast === undefined || slow === undefined ? undefined : [fast, slow];
}

function cardPlan(
  activity: ActivityNote,
  session: SessionNote,
  range: PaceRange | undefined
): CardPlan {
  const verdict =
    range && activity.pace_s_per_km !== undefined && CONTINUOUS_TYPES.has(session.type)
      ? paceVerdict(activity.pace_s_per_km, range)
      : undefined;
  return {
    title: session.title,
    status: session.status,
    ...(session.target_distance_m
      ? { targetDistance: formatKm(metres(session.target_distance_m)) }
      : {}),
    ...(!session.target_distance_m && session.target_duration_s
      ? { targetTime: formatDuration(seconds(session.target_duration_s)) }
      : {}),
    ...(range ? { targetPace: formatPaceRange(range) } : {}),
    ...(verdict ? { paceVerdict: verdict } : {}),
  };
}

export function paceVerdict(pace: number, [fast, slow]: PaceRange): PaceVerdict {
  if (pace < fast - PACE_TOLERANCE_S_PER_KM) return "faster";
  if (pace > slow + PACE_TOLERANCE_S_PER_KM) return "slower";
  return "on-target";
}

function chart(
  laps: readonly LapSummary[],
  range: PaceRange | undefined,
  continuous: boolean
): LapChart | undefined {
  const timed = laps.filter((lap) => lap.distance_m > 0 && lap.duration_s > 0);
  if (timed.length < MIN_CHART_LAPS) return undefined;
  // Warm-ups and recoveries are not held against an interval session's target; without a clear
  // split into fast and slow laps, every lap is.
  const fast = range && !continuous ? workLaps(timed) : undefined;
  const counted = (i: number): boolean => range !== undefined && (fast?.[i] ?? true);
  const total = timed.reduce((sum, lap) => sum + lap.distance_m, 0);
  const bars = timed.map((lap, i): LapBar => {
    const pace = (lap.duration_s / lap.distance_m) * METRES_PER_KM;
    return {
      share: lap.distance_m / total,
      speed: lap.distance_m / lap.duration_s,
      distance: formatKm(metres(lap.distance_m), 2),
      pace: formatPace(secondsPerKm(pace)),
      onTarget: counted(i) && range !== undefined && paceVerdict(pace, range) === "on-target",
    };
  });
  const band = range
    ? ([
        speedOf(range[1] + PACE_TOLERANCE_S_PER_KM),
        speedOf(range[0] - PACE_TOLERANCE_S_PER_KM),
      ] as const)
    : undefined;
  return {
    bars,
    minSpeed: CHART_FLOOR_SHARE * Math.min(...bars.map((bar) => bar.speed), band?.[0] ?? Infinity),
    maxSpeed: Math.max(...bars.map((bar) => bar.speed), band?.[1] ?? 0),
    ...(band ? { band } : {}),
    ...(range
      ? {
          target: {
            laps: fast ? "fast" : "all",
            onTarget: bars.filter((bar) => bar.onTarget).length,
            of: bars.filter((_, i) => counted(i)).length,
          },
        }
      : {}),
  };
}

const speedOf = (paceSPerKm: number): number => METRES_PER_KM / paceSPerKm;
