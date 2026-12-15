import {
  formatPace,
  METRES_PER_KM,
  type Metres,
  metres,
  SECONDS_PER_MINUTE,
  secondsPerKm,
} from "./units";

/** Fastest and slowest pace in seconds per km. */
export type PaceRange = readonly [fast: number, slow: number];

const UNIT = " /km";
const PACE = /(\d{1,2}):(\d{2})/g;
const PACE_RANGE_TEXT = /^\s*\d{1,2}:[0-5]\d(\s*[-–]\s*\d{1,2}:[0-5]\d)?\s*$/;
const DECIMAL = /^\d+([.,]\d+)?$/;

/** "4:10–4:20 /km", or one pace when both ends round to the same second. */
export function formatPaceRange([fast, slow]: PaceRange, { unit = true } = {}): string {
  const pace = (s: number): string => formatPace(secondsPerKm(s)).replace(UNIT, "");
  const text = Math.round(fast) === Math.round(slow) ? pace(fast) : `${pace(fast)}–${pace(slow)}`;
  return unit ? text + UNIT : text;
}

/** Every "m:ss" in the text, as the range from fastest to slowest; undefined without one. */
export function parsePaceRange(text: string): PaceRange | undefined {
  const paces = [...text.matchAll(PACE)].map(
    ([, m = "0", s = "0"]) => Number(m) * SECONDS_PER_MINUTE + Number(s)
  );
  if (paces.length === 0) return undefined;
  return [Math.min(...paces), Math.max(...paces)];
}

/** True for exactly "4:10" or "4:10–4:20" (a hyphen works too), as typed in a form. */
export const isPaceRangeText = (text: string): boolean => PACE_RANGE_TEXT.test(text);

/** "12.5" or "12,5" kilometres as metres; undefined when the text is not a plain number. */
export function parseKm(text: string): Metres | undefined {
  const value = text.trim();
  if (!DECIMAL.test(value)) return undefined;
  return metres(Math.round(Number(value.replace(",", ".")) * METRES_PER_KM));
}
