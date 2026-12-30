import {
  addDays,
  daysBetween,
  type FitnessTrend,
  formatKm,
  metres,
  overview,
  plannedTotal,
  type ProfileRace,
  type TrainingState,
  type Translate,
  type TrendPoint,
  type WeekBar,
} from "@clearpace/core";
import { showDate } from "@/date-format";
import { useView } from "@/preact/view-context";
import { daysText, Metric, NextSession, PredictionMetric } from "./overview-parts";
import { distanceText, WeeksChart } from "./WeeksChart";

interface OverviewViewProps {
  snapshot: TrainingState;
  race: ProfileRace | undefined;
}

/** The runner's training at a glance: this week, recent weeks, the fitness trend and key numbers. */
export function OverviewView({ snapshot, race }: OverviewViewProps) {
  const { t, open } = useView();
  const { plan, next, weeks, average, fitness, longest, easyPercent } = overview(snapshot, race);
  const now = weeks.at(-1);
  const prediction = plan?.prediction;
  return (
    <div className="clearpace-overview">
      <section>
        <h3>{t("overview.this-week")}</h3>
        <p className="clearpace-panel__summary">
          {distanceText(now?.done_m ?? 0, now ? plannedTotal(now) : 0, t)}
        </p>
        {next && <NextSession next={next} />}
        {plan && (
          <div className="clearpace-card__plan">
            <button type="button" className="clearpace-link" onClick={() => open(plan.path)}>
              {plan.note.name}
            </button>
            <span className="clearpace-card__label">{daysText(plan.daysToRace, t)}</span>
          </div>
        )}
      </section>
      {weeks.length > 0 && (
        <section>
          <h3>{t("weeks.title")}</h3>
          <WeeksChart weeks={weeks} summary={averageText(average, t)} />
        </section>
      )}
      <section>
        <h3>{t("overview.fitness")}</h3>
        <Fitness fitness={fitness} weeks={weeks} />
      </section>
      {(longest || easyPercent !== undefined || prediction) && (
        <section>
          <h3>{t("overview.glance")}</h3>
          <dl className="clearpace-card__metrics">
            {longest && (
              <Metric
                label={t("overview.longest")}
                value={formatKm(metres(longest.distance_m))}
                note={t("overview.longest.up-to", { distance: formatKm(metres(longest.upTo_m)) })}
              />
            )}
            {easyPercent !== undefined && (
              <Metric
                label={t("overview.easy")}
                value={t("overview.percent", { percent: easyPercent })}
              />
            )}
            {prediction && <PredictionMetric prediction={prediction} />}
          </dl>
          {prediction?.optimistic && (
            <p className="clearpace-card__label">{t("plan-card.optimistic")}</p>
          )}
        </section>
      )}
    </div>
  );
}

function averageText(
  average: { readonly weeks: number; readonly distance_m: number } | undefined,
  t: Translate
): string {
  if (average === undefined) return t("weeks.hint");
  const distance = formatKm(metres(average.distance_m));
  return average.weeks === 1
    ? t("weeks.last", { distance })
    : t("weeks.average", { weeks: average.weeks, distance });
}

function Fitness({ fitness, weeks }: { fitness: FitnessTrend; weeks: readonly WeekBar[] }) {
  const { t } = useView();
  switch (fitness.kind) {
    case "none":
      return <p className="clearpace-panel__muted">{t("overview.fitness.none")}</p>;
    case "building":
      return (
        <p className="clearpace-panel__muted">
          {t("overview.fitness.building", { week: fitness.week, of: fitness.of })}
        </p>
      );
    case "gaps":
      return (
        <p className="clearpace-panel__muted">
          {t("overview.fitness.gaps", { missing: fitness.missing, runs: fitness.runs })}
        </p>
      );
    case "trend":
      return (
        <>
          <p className="clearpace-overview__trend">
            <span className="clearpace-card__value">{fitness.value}</span>
            {fitness.change !== undefined && (
              <span className="clearpace-card__label">{changeText(fitness.change, t)}</span>
            )}
          </p>
          <TrendLine points={fitness.points} weeks={weeks} />
          {fitness.early && <p className="clearpace-card__label">{t("overview.fitness.early")}</p>}
          <p className="clearpace-card__label">{t("overview.fitness.about")}</p>
        </>
      );
  }
}

function changeText(change: number, t: Translate): string {
  if (change === 0) return t("overview.fitness.same");
  return t(change > 0 ? "overview.fitness.up" : "overview.fitness.down", {
    change: Math.abs(change),
  });
}

const DAYS_PER_WEEK = 7;
/** A shorter line says nothing yet; the number stands alone until then. */
const MIN_LINE_DAYS = 14;
const LINE_HEIGHT = 30;
/** Headroom, so the line's stroke is not cut at its highest point. */
const LINE_TOP = 2;

/** The trend over the same weeks as the distance chart, from zero so small changes stay small. */
function TrendLine({
  points,
  weeks,
}: {
  points: readonly TrendPoint[];
  weeks: readonly WeekBar[];
}) {
  const first = weeks[0]?.week_start;
  if (first === undefined) return null;
  const shown = points.filter((p) => p.date >= first);
  if (shown.length < MIN_LINE_DAYS) return null;
  const days = weeks.length * DAYS_PER_WEEK;
  const highest = Math.max(1, ...shown.map((p) => p.value));
  const x = (date: string) => daysBetween(first, date) + 0.5;
  const y = (value: number) => LINE_HEIGHT - (value / highest) * (LINE_HEIGHT - LINE_TOP);
  const path = shown
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(p.date)},${y(p.value).toFixed(2)}`)
    .join("");
  return (
    <div className="clearpace-weeks" aria-hidden="true">
      <svg viewBox={`0 0 ${days} ${LINE_HEIGHT}`} preserveAspectRatio="none">
        <path className="clearpace-card__line" d={path} />
      </svg>
      <div className="clearpace-weeks__axis">
        <span>{showDate(first, "dayMonth")}</span>
        <span>{showDate(addDays(first, days - 1), "dayMonth")}</span>
      </div>
    </div>
  );
}
