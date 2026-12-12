import type { Translate } from "@clearpace/core";
import { useSyncExternalStore } from "react";
import type { IndexState } from "@/state/index-state";
import { AlertCard } from "./AlertCard";
import { WeekSummary } from "./WeekSummary";

const MAX_PROBLEMS_SHOWN = 5;

interface TrainingPanelProps {
  state: IndexState;
  root: string;
  t: Translate;
  onOpen: (path: string) => void;
  onKeep: (alertId: string) => void;
}

export function TrainingPanel({ state, root, t, onOpen, onKeep }: TrainingPanelProps) {
  const snapshot = useSyncExternalStore(state.subscribe, state.getSnapshot);

  return (
    <section className="clearpace-panel" aria-live="polite">
      <h2 className="clearpace-panel__title">{t("view.title")}</h2>
      {snapshot.status === "loading" && (
        <p className="clearpace-panel__muted">{t("view.loading")}</p>
      )}
      {snapshot.status === "error" && <p className="clearpace-panel__error">{snapshot.message}</p>}
      {snapshot.status === "ready" && (
        <>
          {snapshot.plans + snapshot.sessions + snapshot.workouts === 0 ? (
            <p className="clearpace-panel__muted">{t("view.empty", { root })}</p>
          ) : (
            <p className="clearpace-panel__summary">
              {t("view.summary", {
                plans: snapshot.plans,
                sessions: snapshot.sessions,
                workouts: snapshot.workouts,
              })}
            </p>
          )}
          {snapshot.alerts.map((alert) => (
            <AlertCard key={alert.id} alert={alert} t={t} onKeep={() => onKeep(alert.id)} />
          ))}
          {snapshot.week ? (
            <WeekSummary week={snapshot.week} t={t} onOpen={onOpen} />
          ) : (
            snapshot.plans > 0 && <p className="clearpace-panel__muted">{t("week.no-plan")}</p>
          )}
          {snapshot.problems.length > 0 && (
            <ul className="clearpace-panel__problems">
              {snapshot.problems.slice(0, MAX_PROBLEMS_SHOWN).map(({ path, failure }) => (
                <li key={path}>
                  {failure.reason === "invalid"
                    ? t("view.problem.invalid", { path, issues: failure.issues.join("; ") })
                    : t("view.problem.unsupported-version", {
                        path,
                        version: String(failure.version),
                      })}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
