import { moment } from "obsidian";

/** Today's local calendar date, YYYY-MM-DD: how session and activity dates are written. */
export function localToday(): string {
  return moment().format("YYYY-MM-DD");
}
