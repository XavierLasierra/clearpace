import { formatKm, metres, plannedTotal, type Translate, type WeekBar } from "@clearpace/core";
import { type KeyboardEvent, useState } from "preact/compat";
import { showDate } from "@/date-format";
import { useView } from "@/preact/view-context";

const HEIGHT = 40;
/** Shares of a week's slot: the planned bar, and the narrower one in front for what was run. */
const PLANNED_WIDTH = 0.8;
const DONE_WIDTH = 0.44;

interface WeeksChartProps {
  weeks: readonly WeekBar[];
  /** Under the chart while no week is picked. */
  summary: string;
}

/** Distance run in front of distance planned, one pair of bars per week. */
export function WeeksChart({ weeks, summary }: WeeksChartProps) {
  const { t } = useView();
  const [shown, setShown] = useState<number | undefined>(undefined);
  const highest = Math.max(1, ...weeks.map((w) => Math.max(plannedTotal(w), w.done_m)));
  const height = (m: number) => (m / highest) * HEIGHT;
  const bar = (i: number, width: number) => ({ x: i + (1 - width) / 2, width });
  const week = shown === undefined ? undefined : weeks[shown];
  const [first, last] = [weeks[0], weeks.at(-1)];

  const step = (event: KeyboardEvent) => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const current = weeks.findIndex((w) => w.when === "current");
    const start = current === -1 ? weeks.length - 1 : current;
    setShown(shown === undefined ? start : Math.min(weeks.length - 1, Math.max(0, shown + move)));
  };

  return (
    <figure className="clearpace-weeks">
      <div
        className="clearpace-weeks__track"
        role="group"
        tabIndex={0}
        aria-label={t("weeks.title")}
        onKeyDown={step}
      >
        <svg
          viewBox={`0 0 ${weeks.length} ${HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          onPointerLeave={(event) => {
            // A tap ends with a pointer leave on touch screens; keep the tapped week shown there.
            if (event.pointerType === "mouse") setShown(undefined);
          }}
        >
          {weeks.map((w, i) => {
            const planned = height(w.planned_m);
            const race = height(w.race_m);
            const done = height(w.done_m);
            return (
              <g key={w.week_start} onPointerEnter={() => setShown(i)}>
                <rect
                  className={`clearpace-weeks__slot${shown === i ? " clearpace-weeks__slot--shown" : ""}`}
                  x={i}
                  width={1}
                  y={0}
                  height={HEIGHT}
                />
                <rect
                  className="clearpace-weeks__planned"
                  {...bar(i, PLANNED_WIDTH)}
                  y={HEIGHT - planned}
                  height={planned}
                />
                <rect
                  className="clearpace-weeks__race"
                  {...bar(i, PLANNED_WIDTH)}
                  y={HEIGHT - planned - race}
                  height={race}
                />
                <rect
                  className="clearpace-weeks__run"
                  {...bar(i, DONE_WIDTH)}
                  y={HEIGHT - done}
                  height={done}
                />
              </g>
            );
          })}
        </svg>
      </div>
      {first && last && (
        <div className="clearpace-weeks__axis" aria-hidden="true">
          <span>{showDate(first.week_start, "dayMonth")}</span>
          {last !== first && <span>{showDate(last.week_start, "dayMonth")}</span>}
        </div>
      )}
      <ul className="clearpace-weeks__legend">
        <Key kind="run" label={t("weeks.run")} />
        {weeks.some((w) => w.planned_m > 0) && <Key kind="planned" label={t("weeks.planned")} />}
        {weeks.some((w) => w.race_m > 0) && <Key kind="race" label={t("weeks.race")} />}
      </ul>
      <figcaption className="clearpace-card__caption" aria-live="polite">
        {week ? weekText(week, t) : summary}
      </figcaption>
    </figure>
  );
}

function Key({ kind, label }: { kind: "run" | "planned" | "race"; label: string }) {
  return (
    <li>
      <span className={`clearpace-weeks__key clearpace-weeks__key--${kind}`} aria-hidden="true" />
      {label}
    </li>
  );
}

function weekText(week: WeekBar, t: Translate): string {
  const date = showDate(week.week_start, "dayMonth");
  const planned = plannedTotal(week);
  return week.when === "future"
    ? t("weeks.point-planned", { date, distance: formatKm(metres(planned)) })
    : t("weeks.point", { date, volume: distanceText(week.done_m, planned, t) });
}

/** "8.0 km run of 30.0 km", or only what was run when nothing was planned. */
export function distanceText(done_m: number, planned_m: number, t: Translate): string {
  const done = formatKm(metres(done_m));
  return planned_m > 0
    ? t("plan-view.volume", { done, planned: formatKm(metres(planned_m)) })
    : t("plan-view.volume-unplanned", { done });
}
