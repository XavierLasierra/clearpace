import {
  formatDuration,
  formatKm,
  formatPace,
  metres,
  plannedTotal,
  type PlanCard as Card,
  type PlanCounts,
  seconds,
  secondsPerKm,
} from "@clearpace/core";
import { showDate } from "@/date-format";
import { useView } from "@/preact/view-context";
import { daysText, Metric, NextSession, PredictionMetric } from "./overview-parts";
import { distanceText, WeeksChart } from "./WeeksChart";

const COUNTS = ["done", "partial", "missed", "skipped", "planned"] as const satisfies ReadonlyArray<
  keyof PlanCounts
>;

/** Top of a plan note: the race, the weeks so far and what comes next. */
export function PlanCard({ card }: { card: Card }) {
  const { t } = useView();
  const { goal, prediction, weeks, week, soFar, next, counts, longest } = card;
  const now = week === undefined ? undefined : weeks[week - 1];
  const runs = COUNTS.filter((key) => counts[key] > 0)
    .map((key) => t(`plan-card.count.${key}`, { count: counts[key] }))
    .join(" · ");
  return (
    <div className="clearpace-card">
      <dl className="clearpace-card__metrics">
        <Metric
          label={t("plan-card.race")}
          value={showDate(card.race_date, "dayMonthYear")}
          note={daysText(card.daysToRace, t)}
        />
        {goal && (
          <Metric
            label={t("plan-card.goal")}
            value={formatDuration(seconds(goal.time_s))}
            note={formatPace(secondsPerKm(goal.pace_s_per_km))}
          />
        )}
        {prediction && <PredictionMetric prediction={prediction} />}
      </dl>
      {prediction?.optimistic && (
        <p className="clearpace-card__label">{t("plan-card.optimistic")}</p>
      )}
      {weeks.length === 0 ? (
        <p className="clearpace-card__label">{t("plan-card.empty")}</p>
      ) : (
        <>
          {now && (
            <p className="clearpace-panel__summary">
              {t("plan-card.week", {
                n: week ?? 0,
                total: weeks.length,
                volume: distanceText(now.done_m, plannedTotal(now), t),
              })}
            </p>
          )}
          {next && <NextSession next={next} />}
          <WeeksChart
            weeks={weeks}
            summary={
              soFar
                ? t("weeks.so-far", { volume: distanceText(soFar.done_m, soFar.planned_m, t) })
                : t("weeks.hint")
            }
          />
          <dl className="clearpace-overview__facts">
            <div>
              <dt>{t("plan-card.runs")}</dt>
              <dd>{runs}</dd>
            </div>
            {longest.done_m > 0 && (
              <div>
                <dt>{t("plan-card.longest")}</dt>
                <dd>
                  {formatKm(metres(longest.done_m))}
                  {longest.planned_m > 0 &&
                    ` · ${t("plan-card.longest-of", { distance: formatKm(metres(longest.planned_m)) })}`}
                </dd>
              </div>
            )}
          </dl>
        </>
      )}
    </div>
  );
}
