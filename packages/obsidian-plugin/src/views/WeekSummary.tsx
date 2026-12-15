import {
  type CurrentWeek,
  formatKm,
  type MessageKey,
  metres,
  type SessionNote,
  type Translate,
  type WeekSession,
} from "@clearpace/core";
import { moment } from "obsidian";
import { useId } from "react";

export const STATUS_LABEL: Record<SessionNote["status"], MessageKey> = {
  planned: "week.status.planned",
  done: "week.status.done",
  partial: "week.status.partial",
  skipped: "week.status.skipped",
};

interface WeekSummaryProps {
  week: CurrentWeek;
  t: Translate;
  onOpen: (path: string) => void;
  onEdit: (path: string) => void;
}

/** This week of the active plan: planned against done, one row per session. */
export function WeekSummary({ week, t, onOpen, onEdit }: WeekSummaryProps) {
  const { plan, sessions, unplanned } = week;
  const volume = week.week;
  const titleId = useId();
  return (
    <section className="clearpace-week" aria-labelledby={titleId}>
      <h3 id={titleId} className="clearpace-week__title">
        <button type="button" className="clearpace-link" onClick={() => onOpen(week.planPath)}>
          {plan.name}
        </button>
      </h3>
      <p className="clearpace-panel__summary">
        {t("week.volume", {
          week: moment(volume.week_start).format("D MMM"),
          done: formatKm(metres(volume.actual_distance_m)),
          planned: formatKm(metres(volume.planned_distance_m)),
        })}
      </p>
      {sessions.length === 0 ? (
        <p className="clearpace-panel__muted">{t("week.empty")}</p>
      ) : (
        <SessionList sessions={sessions} t={t} onOpen={onOpen} onEdit={onEdit} />
      )}
      {unplanned > 0 && (
        <p className="clearpace-panel__muted">{t("week.unplanned", { count: unplanned })}</p>
      )}
    </section>
  );
}

interface SessionListProps {
  sessions: readonly WeekSession[];
  t: Translate;
  onOpen: (path: string) => void;
  onEdit: (path: string) => void;
}

/** Sessions as rows that open their note: day, title, distance, status. */
export function SessionList({ sessions, t, onOpen, onEdit }: SessionListProps) {
  return (
    <ul className="clearpace-week__sessions">
      {sessions.map(({ path, session, status, activity }) => {
        const day = moment(session.date).format("ddd D");
        const metresShown = activity?.distance_m ?? session.target_distance_m;
        const km = metresShown === undefined ? "" : formatKm(metres(metresShown));
        const label = t("week.row-label", {
          day,
          title: session.title,
          km,
          status: t(STATUS_LABEL[status]),
        });
        return (
          <li key={path}>
            <button
              type="button"
              className="clearpace-week__row"
              aria-label={label}
              onClick={() => onOpen(path)}
            >
              <span className="clearpace-week__day">{day}</span>
              <span className="clearpace-week__name">{session.title}</span>
              <span className="clearpace-week__km">{km}</span>
              <span className={`clearpace-status clearpace-status--${status}`}>
                {t(STATUS_LABEL[status])}
              </span>
            </button>
            <button
              type="button"
              className="clearpace-week__edit"
              aria-label={t("session-edit.open", { title: session.title })}
              onClick={() => onEdit(path)}
            >
              {t("session-edit.button")}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
