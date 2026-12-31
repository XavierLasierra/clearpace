import type { ExportReminder, MessageKey } from "@clearpace/core";
import { useId } from "preact/compat";
import { showDate } from "@/date-format";
import { useView } from "@/preact/view-context";

const REASON: Record<ExportReminder["kind"], MessageKey> = {
  ended: "export.reminder.ended",
  changed: "export.reminder.changed",
  ending: "export.reminder.ending",
};

interface ExportReminderCardProps {
  reminder: ExportReminder;
  onExport: () => void;
  onDismiss: () => void;
}

/** The workouts on the watch are out of date: why, and a new export. */
export function ExportReminderCard({ reminder, onExport, onDismiss }: ExportReminderCardProps) {
  const { t } = useView();
  const titleId = useId();
  return (
    <section className="clearpace-alert clearpace-alert--low" aria-labelledby={titleId}>
      <h4 id={titleId} className="clearpace-alert__title">
        {t("export.reminder.title")}
      </h4>
      <p className="clearpace-panel__summary">
        {t(REASON[reminder.kind], { date: showDate(reminder.lastRun, "weekdayDayMonth") })}
      </p>
      <button type="button" aria-describedby={titleId} onClick={onExport}>
        {t("export.reminder.export")}
      </button>
      <button type="button" aria-describedby={titleId} onClick={onDismiss}>
        {t("export.reminder.dismiss")}
      </button>
    </section>
  );
}
