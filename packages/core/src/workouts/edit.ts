import { MAX_REPEAT, MIN_REPEAT, type Step } from "./workout";

/**
 * List operations for building a workout. They work on any step shape, so the builder can run
 * them on its form drafts as well as on finished steps.
 */
export type Item<S> = S | RepeatOf<S>;
export interface RepeatOf<S> {
  readonly repeat: number;
  readonly steps: readonly S[];
}

/** A step's place: [item] at the top level, or [repeat, step] inside a repeat. */
export type StepAt = readonly [number] | readonly [number, number];

export const isRepeatOf = <S extends object>(item: Item<S>): item is RepeatOf<S> =>
  "repeat" in item;

/** Adds a step at the end, or at the end of a repeat when one is given. */
export function addStep<S extends object>(items: readonly Item<S>[], step: S, repeatAt?: number) {
  if (repeatAt === undefined) return [...items, step];
  return mapRepeat(items, repeatAt, (r) => ({ ...r, steps: [...r.steps, step] }));
}

/** Adds a repeat of the given steps, run the fewest times a repeat allows. */
export const addRepeat = <S extends object>(items: readonly Item<S>[], steps: readonly S[]) => [
  ...items,
  { repeat: MIN_REPEAT, steps },
];

export function updateStep<S extends object>(items: readonly Item<S>[], at: StepAt, step: S) {
  const [i, j] = at;
  if (j === undefined) return items.map((item, n) => (n === i ? step : item));
  return mapRepeat(items, i, (r) => ({ ...r, steps: r.steps.map((s, n) => (n === j ? step : s)) }));
}

/** How many times a repeat runs, kept within what a watch takes. */
export function setRepeatCount<S extends object>(
  items: readonly Item<S>[],
  at: number,
  count: number
) {
  const repeat = Math.min(MAX_REPEAT, Math.max(MIN_REPEAT, Math.round(count)));
  return mapRepeat(items, at, (r) => ({ ...r, repeat }));
}

/** Removes a step or a whole repeat; a repeat left without steps goes too. */
export function removeAt<S extends object>(items: readonly Item<S>[], at: StepAt): Item<S>[] {
  const [i, j] = at;
  if (j === undefined) return items.filter((_, n) => n !== i);
  const item = items[i];
  if (item && isRepeatOf(item) && item.steps.length === 1) return removeAt(items, [i]);
  return mapRepeat(items, i, (r) => ({ ...r, steps: r.steps.filter((_, n) => n !== j) }));
}

/** Moves a step or repeat one place up (-1) or down (+1) within its own list. */
export function moveAt<S extends object>(items: readonly Item<S>[], at: StepAt, by: -1 | 1) {
  const [i, j] = at;
  if (j === undefined) return swap(items, i, i + by);
  return mapRepeat(items, i, (r) => ({ ...r, steps: swap(r.steps, j, j + by) }));
}

/** The default new step and repeat, as the builder adds them. */
export const NEW_STEP: Step = { kind: "run" };
export const NEW_REPEAT_STEPS: readonly Step[] = [{ kind: "run" }, { kind: "recover" }];

function swap<T>(list: readonly T[], a: number, b: number): T[] {
  const next = [...list];
  const first = next[a];
  const second = next[b];
  if (first === undefined || second === undefined) return next;
  next[a] = second;
  next[b] = first;
  return next;
}

function mapRepeat<S extends object>(
  items: readonly Item<S>[],
  at: number,
  change: (repeat: RepeatOf<S>) => RepeatOf<S>
): Item<S>[] {
  return items.map((item, n) => (n === at && isRepeatOf(item) ? change(item) : item));
}
