export const DAYS_PER_WEEK = 7;
const MS_PER_DAY = 86_400_000;
const ISO_DATE_LENGTH = 10;

/** Shifts an ISO date (YYYY-MM-DD) by whole days, in UTC so time zones cannot move it. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * MS_PER_DAY)
    .toISOString()
    .slice(0, ISO_DATE_LENGTH);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date written YYYY-MM-DD ("2026-02-30" is not). */
export function isIsoDate(text: string): boolean {
  if (!ISO_DATE.test(text)) return false;
  const parsed = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, ISO_DATE_LENGTH) === text;
}

/** Whole days from `from` to `to`; negative when `to` comes first. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY);
}

/** Monday of the ISO week containing an ISO date (YYYY-MM-DD). */
export function weekStart(date: string): string {
  if (!isIsoDate(date)) throw new RangeError(`Expected a calendar date (YYYY-MM-DD), got ${date}`);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const daysSinceMonday = (weekday + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
  return addDays(date, -daysSinceMonday);
}
