import {
  addDays,
  checkPlan,
  formatDuration,
  formatKm,
  type GeneratedPlan,
  HARD_SESSION_TYPES,
  metres,
  planShape,
  ruleFindingMessage,
  seconds,
  type Translate,
  METRES_PER_KM,
  SECONDS_PER_MINUTE,
  DAYS_PER_WEEK,
} from "@clearpace/core";
import { showDate } from "@/date-format";

/** One line on the plan: its weeks, start, peak week and expected race time. */
export function planSummary(plan: GeneratedPlan, t: Translate): string {
  const peak = Math.max(...plan.weeks.map((w) => w.distance_m));
  const race = plan.weeks.at(-1)?.sessions.at(-1);
  const raceTime =
    race?.pace_s_per_km && race.distance_m > 0
      ? formatDuration(seconds((race.pace_s_per_km[0] * race.distance_m) / METRES_PER_KM))
      : "";
  return t("plan-new.summary", {
    weeks: plan.weeks.length,
    start: showDate(plan.startDate, "dayMonthYear"),
    peak: formatKm(metres(peak)),
    time: raceTime,
  });
}

/** Safety-rule findings for the plan, one per rule, at the first week it happens. */
function Warnings({ plan, t }: { plan: GeneratedPlan; t: Translate }) {
  const seen = new Set<string>();
  const findings = checkPlan(planShape(plan)).filter((f) => {
    if (seen.has(f.rule)) return false;
    seen.add(f.rule);
    return true;
  });
  if (findings.length === 0) return null;
  return (
    <div className="clearpace-new-plan__warnings">
      <p>{t("plan-new.warnings")}</p>
      <ul className="clearpace-new-plan__issues">
        {findings.map((finding) => {
          const { level, reason } = ruleFindingMessage(finding);
          return (
            <li key={finding.rule}>
              {t("plan-new.warning", {
                week: finding.week,
                message: t("rule.message", {
                  level: t(level.key, level.vars),
                  reason: t(reason.key, reason.vars),
                }),
              })}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The plan before it is made: its warnings, then a row per week. */
export function PlanPreview({ plan, t }: { plan: GeneratedPlan; t: Translate }) {
  const strength = (plan.input.strengthPerWeek ?? 0) > 0;
  return (
    <>
      <Warnings plan={plan} t={t} />
      <div className="clearpace-new-plan__table-wrap">
        <table className="clearpace-new-plan__table">
          <thead>
            <tr>
              <th scope="col">{t("plan-new.col.week")}</th>
              <th scope="col">{t("plan-new.col.phase")}</th>
              <th scope="col">{t("plan-new.col.distance")}</th>
              <th scope="col">{t("plan-new.col.quality")}</th>
              {strength && <th scope="col">{t("plan-new.col.strength")}</th>}
            </tr>
          </thead>
          <tbody>
            {plan.weeks.map((week, i) => (
              <tr key={addDays(plan.startDate, i * DAYS_PER_WEEK)}>
                <th scope="row">
                  {t("plan-new.week-of", {
                    n: i + 1,
                    date: showDate(addDays(plan.startDate, i * DAYS_PER_WEEK), "dayMonth"),
                  })}
                </th>
                <td>{t(`plan.phase.${week.phase}`)}</td>
                <td className="clearpace-num">{formatKm(metres(week.distance_m))}</td>
                <td>
                  {week.sessions
                    .filter((s) => HARD_SESSION_TYPES.has(s.type) && s.type !== "race")
                    .map((s) => t(`session-type.${s.type}`))
                    .join(", ") || "—"}
                </td>
                {strength && (
                  <td className="clearpace-num">
                    {week.sessions
                      .filter((s) => s.type === "strength")
                      .map((s) =>
                        t("rows.minutes", { minutes: (s.duration_s ?? 0) / SECONDS_PER_MINUTE })
                      )
                      .join(", ") || "—"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="clearpace-panel__muted">{t("plan-new.edit-later")}</p>
    </>
  );
}
