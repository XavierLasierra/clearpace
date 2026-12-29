import type { SessionCard, StepLine } from "@clearpace/core";
import { useView } from "@/preact/view-context";

/** Chart drawing units: bars fill the width; heights are relative to the fastest step. */
const CHART_WIDTH = 100;
const CHART_HEIGHT = 40;
const BAR_GAP = 0.4;

type Workout = NonNullable<SessionCard["workout"]>;

/** A workout's shape, its steps and its total; used by the session card, builder and library. */
export function WorkoutView({ workout }: { workout: Workout }) {
  return (
    <div className="clearpace-workout">
      <WorkoutChart bars={workout.bars} />
      <ol className="clearpace-workout__steps">
        {workout.rows.map((row, i) =>
          "repeat" in row ? (
            <RepeatRow key={i} count={row.repeat} steps={row.steps} />
          ) : (
            <StepRow key={i} line={row} />
          )
        )}
      </ol>
      <p className="clearpace-workout__total">{workout.total}</p>
    </div>
  );
}

function RepeatRow({ count, steps }: { count: number; steps: readonly StepLine[] }) {
  const { t } = useView();
  return (
    <li className="clearpace-workout__repeat">
      <span className="clearpace-workout__count">{t("workout.repeat", { count })}</span>
      <ol className="clearpace-workout__steps">
        {steps.map((line, i) => (
          <StepRow key={i} line={line} />
        ))}
      </ol>
    </li>
  );
}

function StepRow({ line }: { line: StepLine }) {
  return (
    <li className={`clearpace-workout__step clearpace-step--${line.kind}`}>
      <span className="clearpace-workout__kind">{line.label}</span>
      <span className="clearpace-workout__detail">{line.detail}</span>
    </li>
  );
}

function WorkoutChart({ bars }: { bars: Workout["bars"] }) {
  const { t } = useView();
  let x = 0;
  return (
    <svg
      className="clearpace-workout__chart"
      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={t("workout.chart")}
    >
      {bars.map((bar, i) => {
        const width = bar.share * CHART_WIDTH;
        const left = x;
        x += width;
        const height = Math.max(bar.height * CHART_HEIGHT, 1);
        return (
          <rect
            key={i}
            className={`clearpace-workout__bar clearpace-step--${bar.kind}`}
            x={left + BAR_GAP / 2}
            width={Math.max(width - BAR_GAP, BAR_GAP)}
            y={CHART_HEIGHT - height}
            height={height}
          />
        );
      })}
    </svg>
  );
}
