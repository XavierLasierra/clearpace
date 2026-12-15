import { moment } from "obsidian";

/** How dates read on screen; moment follows Obsidian's language. */
const FORMATS = {
  /** "Mon 15" */
  day: "ddd D",
  /** "15 Dec" */
  dayMonth: "D MMM",
  /** "15 Dec 2026" */
  dayMonthYear: "D MMM YYYY",
  /** "Mon 15 Dec" */
  weekdayDayMonth: "ddd D MMM",
  /** "Monday 15 December" */
  longDate: "dddd D MMMM",
  /** "December 2026" */
  month: "MMMM YYYY",
} as const;

export type DateFormat = keyof typeof FORMATS;

/** An ISO date (or moment) written for people. */
export const showDate = (date: string | moment.Moment, format: DateFormat): string =>
  moment(date).format(FORMATS[format]);
