import {
  type ActivityNote,
  type CalendarEntry,
  type CalendarPlan,
  calendarWeeks,
  isSession,
  weekStart,
} from "@clearpace/core";
import { useId } from "react";
import type { PlanFinding } from "@/state/index-state";
import { EntryList, FindingList, stripeClass, volumeText } from "./rows";
import { useView } from "@/react/view-context";
import { showDate } from "@/date-format";

interface ListViewProps {
  /** Active plans the filters show. */
  plans: readonly CalendarPlan[];
  /** Every active plan, hidden ones too: hiding a plan must not change the weeks or totals. */
  activePlans: readonly CalendarPlan[];
  /** Every entry: the plans' sessions set the weeks listed and the planned totals. */
  entries: readonly CalendarEntry[];
  /** The entries the filters let through, which the weeks list. */
  visible: readonly CalendarEntry[];
  runs: readonly ActivityNote[];
  findings: readonly PlanFinding[];
  today: string;
}

/** The active plans week by week, one collapsible week each; this week starts open. */
export function ListView({
  plans,
  activePlans,
  entries,
  visible,
  runs,
  findings,
  today,
}: ListViewProps) {
  const { t, open } = useView();
  const titleId = useId();
  const raceDate = new Map(activePlans.map((p) => [p.id, p.race_date]));
  // A plan's sessions up to race day set the span; a mistyped later date would stretch it.
  const inPlans = (e: CalendarEntry) =>
    isSession(e) && e.date <= (raceDate.get(e.session.plan) ?? "");
  const planSessions = entries.filter(isSession).filter(inPlans);
  const first = planSessions[0]?.date;
  const last = planSessions.at(-1)?.date;
  if (first === undefined || last === undefined) {
    return <p className="clearpace-panel__muted">{t("plan-view.no-active")}</p>;
  }
  const weeks = calendarWeeks(
    visible.filter((e) => !isSession(e) || inPlans(e)),
    planSessions.map((e) => ({ ...e.session, status: e.status })),
    runs,
    first,
    last
  );
  const current = weekStart(today);

  return (
    <section className="clearpace-week" aria-labelledby={titleId}>
      <h3 id={titleId} className="clearpace-week__title">
        {t("plan-view.mode.list")}
      </h3>
      <ul className="clearpace-plan-list">
        {plans.map((plan) => (
          <li key={plan.id} className={stripeClass(plan.id, plans)}>
            <button type="button" className="clearpace-link" onClick={() => open(plan.path)}>
              {t("plan-view.plan", {
                name: plan.name,
                date: showDate(plan.race_date, "dayMonthYear"),
              })}
            </button>
          </li>
        ))}
      </ul>
      <ol className="clearpace-plan-weeks">
        {weeks.map(({ volume, entries: shown }, i) => {
          const sessions = planSessions.filter((e) => weekStart(e.date) === volume.week_start);
          const done = sessions.filter((e) => e.status === "done" || e.status === "partial").length;
          const isCurrent = volume.week_start === current;
          const weekFindings = findings.filter((f) => f.week_start === volume.week_start);
          return (
            <li key={volume.week_start}>
              <details
                className={`clearpace-plan-week${isCurrent ? " clearpace-plan-week--current" : ""}`}
                open={isCurrent}
              >
                <summary>
                  <span className="clearpace-plan-week__head">
                    <span className="clearpace-plan-week__name">
                      {t(isCurrent ? "plan-view.week-current" : "plan-view.week", {
                        n: i + 1,
                        date: showDate(volume.week_start, "dayMonth"),
                      })}
                    </span>
                    <span className="clearpace-num">{volumeText(volume, t)}</span>
                    <span className="clearpace-panel__muted">
                      {t("plan-view.sessions", { done, total: sessions.length })}
                    </span>
                    {weekFindings.length > 0 && (
                      <span className="clearpace-plan-week__warning">
                        {t("plan-view.warnings", { count: weekFindings.length })}
                      </span>
                    )}
                  </span>
                </summary>
                {weekFindings.length > 0 && <FindingList findings={weekFindings} plans={plans} />}
                {shown.length === 0 ? (
                  <p className="clearpace-panel__muted">
                    {t(sessions.length === 0 ? "week.empty" : "week.filtered")}
                  </p>
                ) : (
                  <EntryList entries={shown} plans={plans} />
                )}
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
