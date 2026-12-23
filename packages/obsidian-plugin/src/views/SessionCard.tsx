import type { DoneRun, SessionCard as Card } from "@clearpace/core";
import { showDate } from "@/date-format";
import { useView } from "@/react/view-context";
import { IconButton } from "./IconButton";
import { StatusChip } from "./rows";
import { WorkoutView } from "./WorkoutView";

const SLOT_LABEL = { morning: "slot.morning", afternoon: "slot.afternoon" } as const;

interface SessionCardProps {
  card: Card;
  /** The session note, for the pencil. */
  path: string;
  /** The linked activity's note, once the session is done. */
  activityPath: string | undefined;
}

/** Top of a session note: what to run, step by step, and what was done. */
export function SessionCard({ card, path, activityPath }: SessionCardProps) {
  const { t, open, edit, editWorkout } = useView();
  const when = [showDate(card.date, "weekdayDayMonth"), card.slot && t(SLOT_LABEL[card.slot])]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="clearpace-card">
      <div className="clearpace-card__plan">
        <span className="clearpace-card__label">
          {t(card.type)} · {when}
        </span>
        <StatusChip status={card.status} />
        <span className="clearpace-card__spacer" />
        <IconButton
          icon="pencil"
          label={t("session-edit.open", { title: card.title })}
          onClick={() => edit(path)}
        />
      </div>
      {(card.target || card.pace) && (
        <dl className="clearpace-card__metrics">
          {card.target && <Metric label={t("card.planned")} value={card.target} />}
          {card.pace && <Metric label={t("activity.pace")} value={card.pace} />}
        </dl>
      )}
      {card.workout ? (
        <WorkoutView workout={card.workout} />
      ) : (
        card.type !== "session-type.strength" && (
          <p className="clearpace-card__label">{t("session-card.no-workout")}</p>
        )
      )}
      {card.type !== "session-type.strength" && (
        <div className="clearpace-card__actions">
          <button type="button" onClick={() => editWorkout(path)}>
            {t(card.workout ? "session-card.edit-workout" : "session-card.add-workout")}
          </button>
        </div>
      )}
      {card.done && (
        <div className="clearpace-card__done">
          <span className="clearpace-card__label">{t("session-card.done")}</span>
          <span>{doneText(card.done)}</span>
          {card.done.runs && (
            <ul className="clearpace-card__runs">
              {card.done.runs.map((run) => (
                <li key={run.path}>
                  <button type="button" className="clearpace-link" onClick={() => open(run.path)}>
                    {doneText(run)}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {activityPath && !card.done.runs && (
            <button type="button" className="clearpace-link" onClick={() => open(activityPath)}>
              {t("session-card.open-activity")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const doneText = (run: DoneRun): string =>
  [run.distance, run.time, run.pace].filter(Boolean).join(" · ");

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="clearpace-card__metric">
      <dt>{label}</dt>
      <dd className="clearpace-card__value">{value}</dd>
    </div>
  );
}
