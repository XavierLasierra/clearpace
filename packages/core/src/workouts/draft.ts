import type { MessageKey } from "../i18n/translator";
import { parseDuration } from "../plans/plan-table";
import { formatPaceRange, isPaceRangeText, parseKm, parsePaceRange } from "../units/pace-range";
import { formatDuration, METRES_PER_KM, seconds } from "../units/units";
import { isRepeatOf, type Item, type StepAt } from "./edit";
import { isRepeat, type Step, type StepKind, stepsSchema, type WorkoutItem } from "./workout";

/** A step as the builder's form holds it: choices, and text as typed. */
export interface StepDraft {
  readonly kind: StepKind;
  readonly length: "distance" | "time" | "open";
  /** Kilometres ("0.8") or a time ("1:30", or minutes). */
  readonly lengthText: string;
  readonly target: "none" | "pace" | "hr";
  /** "4:10–4:20" or "150–160". */
  readonly targetText: string;
  readonly note: string;
}

export type DraftItem = Item<StepDraft>;

export interface DraftError {
  readonly at: StepAt;
  readonly error: MessageKey;
}

const HR_TEXT = /^\s*(\d{2,3})(?:\s*[-–]\s*(\d{2,3}))?\s*$/;

export function toDrafts(items: readonly WorkoutItem[]): DraftItem[] {
  return items.map((item) =>
    isRepeat(item) ? { repeat: item.repeat, steps: item.steps.map(toDraft) } : toDraft(item)
  );
}

export function toDraft(step: Step): StepDraft {
  const pace =
    step.pace_min_s_per_km !== undefined && step.pace_max_s_per_km !== undefined
      ? formatPaceRange([step.pace_min_s_per_km, step.pace_max_s_per_km], { unit: false })
      : undefined;
  const hr =
    step.hr_min_bpm !== undefined && step.hr_max_bpm !== undefined
      ? step.hr_min_bpm === step.hr_max_bpm
        ? String(step.hr_min_bpm)
        : `${step.hr_min_bpm}–${step.hr_max_bpm}`
      : undefined;
  return {
    kind: step.kind,
    length: step.distance_m !== undefined ? "distance" : step.duration_s ? "time" : "open",
    lengthText:
      step.distance_m !== undefined
        ? String(step.distance_m / METRES_PER_KM)
        : step.duration_s !== undefined
          ? formatDuration(seconds(step.duration_s))
          : "",
    target: pace ? "pace" : hr ? "hr" : "none",
    targetText: pace ?? hr ?? "",
    note: step.note ?? "",
  };
}

/** The step a draft describes, or what is wrong with it. */
export function fromDraft(draft: StepDraft): Step | MessageKey {
  const length = draftLength(draft);
  if (typeof length === "string") return length;
  const target = draftTarget(draft);
  if (typeof target === "string") return target;
  const note = draft.note.trim();
  return { kind: draft.kind, ...length, ...target, ...(note === "" ? {} : { note }) };
}

/** Every step checked; the workout when all are valid, else each problem and where it is. */
export function fromDrafts(
  items: readonly DraftItem[]
): { ok: true; steps: WorkoutItem[] } | { ok: false; errors: DraftError[] } {
  if (items.length === 0) return { ok: false, errors: [{ at: [0], error: "workout.error.empty" }] };
  const errors: DraftError[] = [];
  const check = (draft: StepDraft, at: StepAt): Step => {
    const step = fromDraft(draft);
    if (typeof step !== "string") return step;
    errors.push({ at, error: step });
    return { kind: draft.kind };
  };
  const steps = items.map((item, i): WorkoutItem =>
    isRepeatOf(item)
      ? { repeat: item.repeat, steps: item.steps.map((s, j) => check(s, [i, j])) }
      : check(item, [i])
  );
  if (errors.length > 0) return { ok: false, errors };
  // The form cannot make an invalid workout; this guards the frontmatter all the same.
  if (!stepsSchema.safeParse(steps).success) {
    return { ok: false, errors: [{ at: [0], error: "workout.error.empty" }] };
  }
  return { ok: true, steps };
}

function draftLength(draft: StepDraft): Pick<Step, "distance_m" | "duration_s"> | MessageKey {
  if (draft.length === "open") return {};
  if (draft.length === "distance") {
    const distance = parseKm(draft.lengthText);
    return distance === undefined || distance <= 0
      ? "workout.error.distance"
      : { distance_m: distance };
  }
  const duration = parseDuration(draft.lengthText);
  return duration === undefined || duration <= 0 ? "workout.error.time" : { duration_s: duration };
}

function draftTarget(
  draft: StepDraft
):
  Pick<Step, "pace_min_s_per_km" | "pace_max_s_per_km" | "hr_min_bpm" | "hr_max_bpm"> | MessageKey {
  if (draft.target === "none") return {};
  if (draft.target === "pace") {
    const range = isPaceRangeText(draft.targetText) ? parsePaceRange(draft.targetText) : undefined;
    return range
      ? { pace_min_s_per_km: range[0], pace_max_s_per_km: range[1] }
      : "workout.error.pace";
  }
  const match = HR_TEXT.exec(draft.targetText);
  if (!match) return "workout.error.hr";
  const a = Number(match[1]);
  const b = Number(match[2] ?? match[1]);
  return a > 0 ? { hr_min_bpm: Math.min(a, b), hr_max_bpm: Math.max(a, b) } : "workout.error.hr";
}
