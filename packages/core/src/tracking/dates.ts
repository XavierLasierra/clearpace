const MS_PER_DAY = 86_400_000;
const ISO_DATE_LENGTH = 10;

/** Shifts an ISO date (YYYY-MM-DD) by whole days, in UTC so time zones cannot move it. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * MS_PER_DAY)
    .toISOString()
    .slice(0, ISO_DATE_LENGTH);
}
