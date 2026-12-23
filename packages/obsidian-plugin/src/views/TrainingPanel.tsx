import { type CalendarShow, type Skipped, type Translate, visibleEntries } from "@clearpace/core";
import { useId, useState, useSyncExternalStore } from "react";
import { useView, type ViewActions, ViewProvider } from "@/react/view-context";
import type { IndexSnapshot, IndexState } from "@/state/index-state";
import { AlertCard } from "./AlertCard";
import { Tabs, tabPanelProps } from "./controls";
import { IconButton } from "./IconButton";
import { ListView } from "./ListView";
import { MonthView } from "./MonthView";
import { ViewFilters } from "./ViewFilters";
import { WeekView } from "./WeekView";

type Mode = "week" | "list" | "month";
const MODE_LABEL = {
  week: "plan-view.mode.week",
  list: "plan-view.mode.list",
  month: "plan-view.mode.month",
} as const;

const MAX_PROBLEMS_SHOWN = 5;

interface TrainingPanelProps {
  state: IndexState;
  actions: ViewActions;
  onKeep: (alertId: string) => void;
  /** Vault folder watched for activity files, shown so users know where to drop them. */
  importFolder: string;
  onImport: () => void;
  /** Writes the coming workouts as files for a watch. */
  onExport: () => void;
  /** True once a service such as Garmin is connected. */
  hasSources: boolean;
  onConnect: () => void;
  onSync: () => void;
  onRecalculate: (planId: string) => void;
  onNewPlan: () => void;
}

export function TrainingPanel({
  state,
  actions,
  importFolder,
  onImport,
  onExport,
  hasSources,
  onConnect,
  onSync,
  onKeep,
  onRecalculate,
  onNewPlan,
}: TrainingPanelProps) {
  const { t } = actions;
  const snapshot = useSyncExternalStore(state.subscribe, state.getSnapshot);
  const [mode, setMode] = useState<Mode>("week");
  const panelId = useId();
  const [show, setShow] = useState<CalendarShow>("all");
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const toggle = (planId: string) =>
    setHidden((was) => {
      const next = new Set(was);
      if (!next.delete(planId)) next.add(planId);
      return next;
    });
  // Only generated plans can be recalculated; a hand-written plan is the user's to change.
  const recalcPlan =
    snapshot.status === "ready" && snapshot.week?.plan.authored === "generated"
      ? snapshot.week.plan.id
      : undefined;

  return (
    <ViewProvider value={actions}>
      <section className="clearpace-panel">
        <header className="clearpace-panel__header">
          <h2 className="clearpace-panel__title">{t("view.title")}</h2>
          <div className="clearpace-panel__actions" role="group" aria-label={t("view.actions")}>
            <IconButton icon="plus" label={t("command.new-plan")} onClick={onNewPlan} />
            <IconButton icon="download" label={t("view.import")} onClick={onImport} />
            <IconButton icon="watch" label={t("command.export-workouts")} onClick={onExport} />
            {hasSources ? (
              <IconButton icon="refresh-cw" label={t("view.sync")} onClick={onSync} />
            ) : (
              <IconButton icon="plug" label={t("view.connect")} onClick={onConnect} />
            )}
          </div>
        </header>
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
              <p className="clearpace-panel__meta">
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
                onKeep={() => onKeep(alert.id)}
                {...(recalcPlan ? { onRecalculate: () => onRecalculate(recalcPlan) } : {})}
              />
            ))}
            {snapshot.week || snapshot.entries.length > 0 ? (
              <>
                <Tabs
                  label={t("plan-view.mode")}
                  panelId={panelId}
                  options={(Object.keys(MODE_LABEL) as Mode[]).map((key) => ({
                    value: key,
                    label: t(MODE_LABEL[key]),
                  }))}
                  value={mode}
                  onChange={setMode}
                />
                <div className="clearpace-panel__body" {...tabPanelProps(panelId, mode)}>
                  {mode === "week" ? (
                    <>
                      <WeekView
                        plans={snapshot.calendarPlans}
                        entries={snapshot.entries}
                        runs={snapshot.runs}
                        today={snapshot.today}
                      />
                      {!snapshot.week && <NoPlan plans={snapshot.plans} onNewPlan={onNewPlan} />}
                    </>
                  ) : (
                    <Browse
                      snapshot={snapshot}
                      mode={mode}
                      show={show}
                      onShow={setShow}
                      hidden={hidden}
                      onToggle={toggle}
                      month={month ?? snapshot.today.slice(0, 7)}
                      onMonth={setMonth}
                    />
                  )}
                </div>
              </>
            ) : (
              <NoPlan plans={snapshot.plans} onNewPlan={onNewPlan} />
            )}
            {snapshot.problems.length > 0 && (
              <ul className="clearpace-panel__problems">
                {snapshot.problems.slice(0, MAX_PROBLEMS_SHOWN).map((problem) => (
                  <li key={problem.path}>{problemText(problem, t)}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </ViewProvider>
  );
}

function problemText({ path, failure }: Skipped, t: Translate): string {
  switch (failure.reason) {
    case "invalid":
      return t("view.problem.invalid", { path, issues: failure.issues.join("; ") });
    case "duplicate":
      return t("view.problem.duplicate", { path, of: failure.of });
    case "unsupported-version":
      return t("view.problem.unsupported-version", { path, version: String(failure.version) });
  }
}

type Ready = Extract<IndexSnapshot, { status: "ready" }>;

function NoPlan({ plans, onNewPlan }: { plans: number; onNewPlan: () => void }) {
  const { t } = useView();
  return (
    <div className="clearpace-panel__empty">
      {plans > 0 && <p className="clearpace-panel__muted">{t("week.no-plan")}</p>}
      <button type="button" className="mod-cta" onClick={onNewPlan}>
        {t("command.new-plan")}
      </button>
    </div>
  );
}

interface BrowseProps {
  snapshot: Ready;
  mode: "list" | "month";
  show: CalendarShow;
  onShow: (show: CalendarShow) => void;
  hidden: ReadonlySet<string>;
  onToggle: (planId: string) => void;
  month: string;
  onMonth: (month: string) => void;
}

/** List and Month: the same filters over the same entries. */
function Browse({ snapshot, mode, show, onShow, hidden, onToggle, month, onMonth }: BrowseProps) {
  // List follows active plans; Month any plan with a session in the month, past ones too.
  const plans =
    mode === "list"
      ? snapshot.calendarPlans.filter((p) => p.active)
      : snapshot.calendarPlans.filter((p) =>
          snapshot.entries.some(
            (e) => e.kind === "session" && e.session.plan === p.id && e.date.startsWith(month)
          )
        );
  const shownPlans = plans.filter((p) => !hidden.has(p.id));
  const visible = visibleEntries(snapshot.entries, show, hidden);
  const findings = snapshot.findings.filter((f) => !hidden.has(f.plan));
  return (
    <>
      <ViewFilters show={show} onShow={onShow} plans={plans} hidden={hidden} onToggle={onToggle} />
      {mode === "list" ? (
        <ListView
          plans={shownPlans}
          entries={snapshot.entries}
          visible={visible}
          runs={snapshot.runs}
          findings={findings}
          today={snapshot.today}
        />
      ) : (
        <MonthView
          plans={shownPlans}
          entries={visible}
          findings={findings}
          today={snapshot.today}
          month={month}
          onMonth={onMonth}
        />
      )}
    </>
  );
}
