import type { MessageKey } from "../i18n/translator";
import type { SessionNote } from "../vault/schema";
import type { WeekSession } from "./current-week";

/** The note's status, "missed" when no one chose to skip it, or "harder" for an easy session run too hard. */
export type ShownStatus = SessionNote["status"] | "missed" | "harder";

export const STATUS_LABEL: Record<ShownStatus, MessageKey> = {
  planned: "week.status.planned",
  done: "week.status.done",
  partial: "week.status.partial",
  skipped: "week.status.skipped",
  missed: "week.status.missed",
  harder: "week.status.harder",
};

/** A finished easy session that was run too hard says so; a partial one stays partial. */
export function shownStatus({
  status,
  harder,
  session,
}: Pick<WeekSession, "status" | "harder" | "session">): ShownStatus {
  if (status === "skipped" && session.skipped_by !== "user") return "missed";
  return status === "done" && harder ? "harder" : status;
}
