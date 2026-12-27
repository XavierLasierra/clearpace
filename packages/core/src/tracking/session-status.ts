import type { MessageKey } from "../i18n/translator";
import type { SessionNote } from "../vault/schema";
import type { WeekSession } from "./current-week";

/** The note's status, or "harder" for an easy session that was run too hard. */
export type ShownStatus = SessionNote["status"] | "harder";

export const STATUS_LABEL: Record<ShownStatus, MessageKey> = {
  planned: "week.status.planned",
  done: "week.status.done",
  partial: "week.status.partial",
  skipped: "week.status.skipped",
  harder: "week.status.harder",
};

/** A finished easy session that was run too hard says so; a partial one stays partial. */
export const shownStatus = ({ status, harder }: WeekSession): ShownStatus =>
  status === "done" && harder ? "harder" : status;
