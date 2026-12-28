import { shownStatus, type ShownStatus } from "../tracking/session-status";
import { sessionPaceRange } from "../activities/activity-card";
import type { MessageKey, Translate } from "../i18n/translator";
import { formatPaceRange, type PaceRange } from "../units/pace-range";
import {
  formatDuration,
  formatKm,
  formatPace,
  METRES_PER_KM,
  metres,
  seconds,
  secondsPerKm,
} from "../units/units";
import { doneTotal } from "../tracking/session-runs";
import { type CardBlock, cardSection, withCardSection } from "../vault/card-block";
import { type ActivityNote, isRun, type SessionNote, type SessionSlot } from "../vault/schema";
import {
  isRepeat,
  type Step,
  type StepKind,
  type WorkoutBar,
  type WorkoutItem,
  workoutBars,
  workoutTotals,
} from "../workouts/workout";
import type { Entry } from "../tracking/links";

/** Name of the fenced code block that shows the card at the top of a session note. */
export const SESSION_CARD: CardBlock = {
  name: "clearpace-session",
  text: "ClearPace planned workout",
};

/** Pace for steps without a target when nothing slower is known: an easy 6:00 /km. */
const DEFAULT_EASY_PACE: PaceRange = [360, 360];

export const STEP_KIND_LABEL: Record<StepKind, MessageKey> = {
  warmup: "workout.kind.warmup",
  run: "workout.kind.run",
  recover: "workout.kind.recover",
  rest: "workout.kind.rest",
  cooldown: "workout.kind.cooldown",
};

export interface StepLine {
  readonly kind: StepKind;
  /** "Warm-up", "Run"… */
  readonly label: string;
  /** "2.0 km · 5:30–6:00 /km" */
  readonly detail: string;
}

export type StepRow = StepLine | { readonly repeat: number; readonly steps: readonly StepLine[] };

export interface DoneRun {
  readonly distance?: string;
  readonly time: string;
  readonly pace?: string;
}

export interface SessionCard {
  readonly title: string;
  readonly type: MessageKey;
  readonly date: string;
  readonly slot?: SessionSlot;
  readonly status: ShownStatus;
  /** "8.0 km" or "45:00". */
  readonly target?: string;
  /** "4:10–4:20 /km" */
  readonly pace?: string;
  readonly workout?: {
    readonly rows: readonly StepRow[];
    readonly bars: readonly WorkoutBar[];
    /** "10.0 km · about 52:00", or "… + lap button" when a step has no length. */
    readonly total: string;
  };
  /** What was done, once an activity is linked. */
  readonly done?: DoneRun & {
    /** Each run in the order it was run, when there are several; the total then has no pace. */
    readonly runs?: ReadonlyArray<DoneRun & { readonly path: string }>;
  };
}

/**
 * A planned session at a glance: what it is, its steps and targets, and what was done in `runs`,
 * the main run first.
 */
export function sessionCard(
  session: SessionNote,
  runs: readonly Entry<ActivityNote>[],
  t: Translate
): SessionCard {
  const range = sessionPaceRange(session);
  const done = doneView(runs);
  const target = session.target_distance_m
    ? formatKm(metres(session.target_distance_m))
    : session.target_duration_s
      ? formatDuration(seconds(session.target_duration_s))
      : undefined;
  return {
    title: session.title,
    type: `session-type.${session.type}`,
    date: session.date,
    ...(session.slot ? { slot: session.slot } : {}),
    status: shownStatus({ status: session.status, session }),
    ...(target ? { target } : {}),
    ...(range ? { pace: formatPaceRange(range) } : {}),
    ...(session.steps ? { workout: workoutView(session.steps, range, t) } : {}),
    ...(done ? { done } : {}),
  };
}

/** Rows, bars and total of a workout, shared by the session card, builder and library notes. */
export function workoutView(
  steps: readonly WorkoutItem[],
  sessionPace: PaceRange | undefined,
  t: Translate
): NonNullable<SessionCard["workout"]> {
  const easy = easyPace(steps, sessionPace);
  const totals = workoutTotals(steps, easy);
  const time = t("workout.about", { time: formatDuration(seconds(totals.duration_s)) });
  const total = [formatKm(metres(totals.distance_m)), time].join(" · ");
  return {
    rows: steps.map((item) =>
      isRepeat(item)
        ? { repeat: item.repeat, steps: item.steps.map((s) => stepLine(s, t)) }
        : stepLine(item, t)
    ),
    bars: workoutBars(steps, easy),
    total: totals.open ? t("workout.total-open", { total }) : total,
  };
}

/** The slowest pace target in the workout stands in for steps without one, as easy running. */
function easyPace(steps: readonly WorkoutItem[], sessionPace: PaceRange | undefined): PaceRange {
  const slowest = steps
    .flatMap((item) => (isRepeat(item) ? item.steps : [item]))
    .flatMap((s) =>
      s.pace_min_s_per_km !== undefined && s.pace_max_s_per_km !== undefined
        ? [[s.pace_min_s_per_km, s.pace_max_s_per_km] as const]
        : []
    )
    .sort((a, b) => b[1] - a[1])[0];
  return slowest ?? sessionPace ?? DEFAULT_EASY_PACE;
}

export function stepLine(step: Step, t: Translate): StepLine {
  const length =
    step.distance_m !== undefined
      ? formatStepDistance(step.distance_m)
      : step.duration_s !== undefined
        ? formatDuration(seconds(step.duration_s))
        : t("workout.lap-button");
  const target =
    step.pace_min_s_per_km !== undefined && step.pace_max_s_per_km !== undefined
      ? formatPaceRange([step.pace_min_s_per_km, step.pace_max_s_per_km])
      : step.hr_min_bpm !== undefined && step.hr_max_bpm !== undefined
        ? t("workout.hr-range", { min: step.hr_min_bpm, max: step.hr_max_bpm })
        : undefined;
  return {
    kind: step.kind,
    label: t(STEP_KIND_LABEL[step.kind]),
    detail: [length, target, step.note].filter((part) => part !== undefined).join(" · "),
  };
}

/** "800 m" under a kilometre, "2.0 km" from one. */
export function formatStepDistance(distance_m: number): string {
  return distance_m < METRES_PER_KM ? `${Math.round(distance_m)} m` : formatKm(metres(distance_m));
}

function doneView(all: readonly Entry<ActivityNote>[]): SessionCard["done"] {
  const [main, ...others] = all;
  if (main === undefined) return undefined;
  const extras = others.filter(([, run]) => isRun(run) === isRun(main[1]));
  const total = doneTotal({ activity: main[1], extras: extras.map(([, run]) => run) });
  if (extras.length === 0 || total === undefined) return doneRun(main[1]);
  const inOrder = [main, ...extras].sort(([, a], [, b]) => startOf(a) - startOf(b));
  return {
    ...(isRun(main[1]) ? { distance: formatKm(metres(total.distance_m)) } : {}),
    time: formatDuration(seconds(total.duration_s)),
    runs: inOrder.map(([path, run]) => ({ path, ...doneRun(run) })),
  };
}

const startOf = (activity: ActivityNote): number => Date.parse(activity.start ?? activity.date);

function doneRun(activity: ActivityNote): DoneRun {
  const time = formatDuration(seconds(activity.duration_s));
  if (!isRun(activity)) return { time };
  return {
    distance: formatKm(metres(activity.distance_m)),
    time,
    ...(activity.pace_s_per_km === undefined
      ? {}
      : { pace: formatPace(secondsPerKm(activity.pace_s_per_km)) }),
  };
}

/** The session card's section at the top of a session note. */
export const sessionCardSection = (t: Translate): string[] =>
  cardSection(SESSION_CARD, t("session.workout"));

/** Puts the session card at the top of an older session note; see withCardSection. */
export const withSessionCard = (body: string, t: Translate): string | undefined =>
  withCardSection(body, SESSION_CARD, t("session.workout"));
