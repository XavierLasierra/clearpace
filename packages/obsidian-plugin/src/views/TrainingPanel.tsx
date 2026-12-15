import type { Translate } from "@clearpace/core";
import { useState, useSyncExternalStore } from "react";
import type { IndexState } from "@/state/index-state";
import { AlertCard } from "./AlertCard";
import { PlanWeeks } from "./PlanWeeks";
import { WeekSummary } from "./WeekSummary";

const MAX_PROBLEMS_SHOWN = 5;

interface TrainingPanelProps {
  state: IndexState;
  t: Translate;
  onOpen: (path: string) => void;
  onKeep: (alertId: string) => void;
  /** Vault folder watched for activity files, shown so users know where to drop them. */
  importFolder: string;
  onImport: () => void;
  /** True once a service such as Garmin is connected. */
  hasSources: boolean;
  onConnect: () => void;
  onSync: () => void;
  onRecalculate: (planId: string) => void;
  onNewPlan: () => void;
  onEdit: (path: string) => void;
}

export function TrainingPanel({
  state,
  t,
  importFolder,
  onImport,
  hasSources,
  onConnect,
  onSync,
  onOpen,
  onKeep,
  onRecalculate,
  onNewPlan,
  onEdit,
}: TrainingPanelProps) {
  const snapshot = useSyncExternalStore(state.subscribe, state.getSnapshot);
  const [mode, setMode] = useState<"week" | "plan">("week");
  // Only generated plans can be recalculated; a hand-written plan is the user's to change.
  const recalcPlan =
    snapshot.status === "ready" && snapshot.week?.plan.authored === "generated"
      ? snapshot.week.plan.id
      : undefined;

  return (
    <section className="clearpace-panel">
      <h2 className="clearpace-panel__title">{t("view.title")}</h2>
      <div className="clearpace-panel__actions" role="group" aria-label={t("view.actions")}>
        <button type="button" onClick={onImport}>
          {t("view.import")}
        </button>
        {hasSources ? (
          <button type="button" onClick={onSync}>
            {t("view.sync")}
          </button>
        ) : (
          <button type="button" onClick={onConnect}>
            {t("view.connect")}
          </button>
        )}
      </div>
      {snapshot.status === "loading" && (
        <p className="clearpace-panel__muted" role="status">
          {t("view.loading")}
        </p>
      )}
      {snapshot.status === "error" && (
        <p className="clearpace-panel__error" role="alert">
          {snapshot.message}
        </p>
      )}
      {snapshot.status === "ready" && (
        <>
          {snapshot.plans + snapshot.sessions + snapshot.activities === 0 ? (
            <p className="clearpace-panel__muted">{t("view.empty", { folder: importFolder })}</p>
          ) : (
            <p className="clearpace-panel__summary">
              {t("view.summary", {
                plans: snapshot.plans,
                sessions: snapshot.sessions,
                activities: snapshot.activities,
              })}
            </p>
          )}
          {snapshot.alerts.map((alert) => (
            <AlertCard
              key={alert.id}
              alert={alert}
              t={t}
              onKeep={() => onKeep(alert.id)}
              {...(recalcPlan ? { onRecalculate: () => onRecalculate(recalcPlan) } : {})}
            />
          ))}
          {snapshot.week ? (
            <>
              <div className="clearpace-toggle" role="group" aria-label={t("plan-view.mode")}>
                <button
                  type="button"
                  aria-pressed={mode === "week"}
                  onClick={() => setMode("week")}
                >
                  {t("plan-view.mode.week")}
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "plan"}
                  onClick={() => setMode("plan")}
                >
                  {t("plan-view.mode.plan")}
                </button>
              </div>
              {mode === "week" ? (
                <WeekSummary week={snapshot.week} t={t} onOpen={onOpen} onEdit={onEdit} />
              ) : (
                <PlanWeeks
                  key={snapshot.week.plan.id}
                  week={snapshot.week}
                  findings={snapshot.findings}
                  t={t}
                  onOpen={onOpen}
                  onEdit={onEdit}
                />
              )}
            </>
          ) : (
            <div className="clearpace-panel__empty">
              {snapshot.plans > 0 && <p className="clearpace-panel__muted">{t("week.no-plan")}</p>}
              <button type="button" className="mod-cta" onClick={onNewPlan}>
                {t("command.new-plan")}
              </button>
            </div>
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
