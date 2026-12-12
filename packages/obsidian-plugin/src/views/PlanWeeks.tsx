import {
  type CurrentWeek,
  formatKm,
  metres,
  type RuleFinding,
  ruleFindingMessage,
  type Translate,
} from "@clearpace/core";
import { moment } from "obsidian";
import { useId } from "react";
import { SessionList } from "./WeekSummary";

interface PlanWeeksProps {
  week: CurrentWeek;
  findings: ReadonlyArray<RuleFinding & { readonly week_start: string }>;
  t: Translate;
  onOpen: (path: string) => void;
  onEdit: (path: string) => void;
}

/** The whole plan, one collapsible week each; this week starts open. */
export function PlanWeeks({ week, findings, t, onOpen, onEdit }: PlanWeeksProps) {
  const titleId = useId();
  const current = week.week.week_start;
  return (
    <section className="clearpace-week" aria-labelledby={titleId}>
      <h3 id={titleId} className="clearpace-week__title">
        <button type="button" className="clearpace-link" onClick={() => onOpen(week.planPath)}>
          {week.plan.name}
        </button>
      </h3>
      <p className="clearpace-panel__summary">
        {t("plan-view.race", {
          date: moment(week.plan.race_date).format("D MMM YYYY"),
          weeks: week.weeks.length,
        })}
      </p>
      <ol className="clearpace-plan-weeks">
        {week.weeks.map(({ volume, sessions }, i) => {
          const done = sessions.filter((s) => s.status === "done" || s.status === "partial").length;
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
                        date: moment(volume.week_start).format("D MMM"),
                      })}
                    </span>
                    <span className="clearpace-num">
                      {t("plan-view.volume", {
                        done: formatKm(metres(volume.actual_distance_m)),
                        planned: formatKm(metres(volume.planned_distance_m)),
                      })}
                    </span>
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
                {weekFindings.length > 0 && (
                  <ul className="clearpace-plan-week__findings">
                    {weekFindings.map((finding, n) => {
                      const { level, reason } = ruleFindingMessage(finding);
                      return (
                        <li key={`${finding.rule}-${n}`}>
                          {t("rule.message", {
                            level: t(level.key, level.vars),
                            reason: t(reason.key, reason.vars),
                          })}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {sessions.length === 0 ? (
                  <p className="clearpace-panel__muted">{t("week.empty")}</p>
                ) : (
                  <SessionList sessions={sessions} t={t} onOpen={onOpen} onEdit={onEdit} />
                )}
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
