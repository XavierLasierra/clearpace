import type { AlertLevel, MessageKey, Translate, WeekAlert } from "@clearpace/core";
import { moment } from "obsidian";
import { useId } from "react";

const TITLE: Record<AlertLevel, MessageKey> = {
  low: "alert.title.low",
  medium: "alert.title.medium",
  high: "alert.title.high",
};

interface AlertCardProps {
  alert: WeekAlert & { level: AlertLevel };
  t: Translate;
  onKeep: () => void;
  /** Present when the plan can be recalculated (a generated plan). */
  onRecalculate?: () => void;
}

/** One week's drift alert: its level, every reason, and the choice to keep the plan. */
export function AlertCard({ alert, t, onKeep, onRecalculate }: AlertCardProps) {
  const titleId = useId();
  return (
    <section
      className={`clearpace-alert clearpace-alert--${alert.level}`}
      aria-labelledby={titleId}
    >
      <h4 id={titleId} className="clearpace-alert__title">
        {t(TITLE[alert.level], { week: moment(alert.week_start).format("D MMM") })}
      </h4>
      <ul className="clearpace-alert__reasons">
        {alert.signals.map((signal, i) => (
          <li key={`${signal.kind}-${i}`}>{t(signal.key, signal.vars)}</li>
        ))}
      </ul>
      {alert.acwr !== undefined && (
        <p className="clearpace-panel__muted">{t("alert.acwr", { acwr: alert.acwr })}</p>
      )}
      <button type="button" aria-describedby={titleId} onClick={onKeep}>
        {t("alert.keep")}
      </button>
      {onRecalculate && (
        <button type="button" aria-describedby={titleId} onClick={onRecalculate}>
          {t("alert.recalculate")}
        </button>
      )}
    </section>
  );
}
