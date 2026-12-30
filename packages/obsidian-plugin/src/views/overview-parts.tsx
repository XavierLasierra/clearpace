import {
  formatDuration,
  formatKm,
  metres,
  type RacePrediction,
  seconds,
  type SessionEntry,
  type Translate,
} from "@clearpace/core";
import { showDate } from "@/date-format";
import { useView } from "@/preact/view-context";

/** Pieces the plan card and the Overview tab share. */

interface MetricProps {
  label: string;
  value: string;
  note?: string | undefined;
}

export function Metric({ label, value, note }: MetricProps) {
  return (
    <div className="clearpace-card__metric">
      <dt>{label}</dt>
      <dd className="clearpace-card__value">{value}</dd>
      {note && <dd className="clearpace-card__note">{note}</dd>}
    </div>
  );
}

export function daysText(days: number, t: Translate): string {
  if (days < 0) return t("plan-card.over");
  if (days === 0) return t("plan-card.today");
  return days === 1 ? t("plan-card.day") : t("plan-card.days", { days });
}

export function PredictionMetric({ prediction }: { prediction: RacePrediction }) {
  const { t } = useView();
  const { distance: from, date } = prediction.from;
  const distance = t(`distance.${from}`);
  return (
    <Metric
      label={t("plan-card.prediction")}
      value={formatDuration(seconds(prediction.time_s))}
      note={
        date === undefined
          ? t("plan-card.from", { distance })
          : t("plan-card.from-dated", { distance, date: showDate(date, "dayMonthYear") })
      }
    />
  );
}

/** The next session, as a link to its note. */
export function NextSession({ next }: { next: SessionEntry }) {
  const { t, open } = useView();
  const { session, path, date } = next;
  const when = [
    showDate(date, "weekdayDayMonth"),
    ...(session.target_distance_m ? [formatKm(metres(session.target_distance_m))] : []),
  ].join(" · ");
  return (
    <div className="clearpace-card__plan">
      <span className="clearpace-card__label">{t("plan-card.next")}</span>
      <button type="button" className="clearpace-link" onClick={() => open(path)}>
        {session.title}
      </button>
      <span className="clearpace-card__label">{when}</span>
    </div>
  );
}
