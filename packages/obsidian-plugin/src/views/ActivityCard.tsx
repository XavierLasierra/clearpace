import type { ActivityCard as Card, LapChart, PaceVerdict, Translate } from "@clearpace/core";
import { useState } from "react";
import { ProfileCharts } from "./ProfileCharts";
import { STATUS_LABEL } from "./WeekSummary";

const VERDICT_LABEL = {
  "on-target": "card.pace.on-target",
  faster: "card.pace.faster",
  slower: "card.pace.slower",
} as const satisfies Record<PaceVerdict, string>;

/** Chart drawing units: bars fill the width, heights are relative to the fastest lap. */
const CHART_WIDTH = 100;
const CHART_HEIGHT = 40;
const BAR_GAP = 0.4;

interface ActivityCardProps {
  card: Card;
  t: Translate;
  /** Opens the linked session; undefined for an unplanned run. */
  onOpenSession: (() => void) | undefined;
  onLink: () => void;
  /** The route is drawn without its first and last stretch (the route setting). */
  routeTrimmed: boolean;
}

/** Top of an activity note: planned against done, four numbers, the laps, then the run itself. */
export function ActivityCard({ card, t, onOpenSession, onLink, routeTrimmed }: ActivityCardProps) {
  const { plan } = card;
  return (
    <div className="clearpace-card">
      <div className="clearpace-card__plan">
        {plan && onOpenSession ? (
          <>
            <span className="clearpace-card__label">{t("card.planned")}</span>
            <button type="button" className="clearpace-link" onClick={onOpenSession}>
              {plan.title}
            </button>
            <span className={`clearpace-status clearpace-status--${plan.status}`}>
              {t(STATUS_LABEL[plan.status])}
            </span>
          </>
        ) : (
          <>
            <span className="clearpace-card__label">{t("card.unplanned")}</span>
            <button type="button" className="clearpace-link" onClick={onLink}>
              {t("card.link")}
            </button>
          </>
        )}
      </div>
      <dl className="clearpace-card__metrics">
        <Metric
          label={t("activity.distance")}
          value={card.distance}
          {...(plan?.targetDistance ? { note: t("card.of", { target: plan.targetDistance }) } : {})}
        />
        <Metric
          label={t("activity.time")}
          value={card.time}
          {...(plan?.targetTime ? { note: t("card.of", { target: plan.targetTime }) } : {})}
        />
        <Metric
          label={t("activity.pace")}
          value={card.pace ?? "–"}
          {...(plan?.targetPace
            ? {
                note: plan.paceVerdict
                  ? t(VERDICT_LABEL[plan.paceVerdict])
                  : t("card.target", { pace: plan.targetPace }),
                ...(plan.paceVerdict ? { tone: plan.paceVerdict } : {}),
              }
            : {})}
        />
        <Metric label={t("activity.hr")} value={card.hr === undefined ? "–" : String(card.hr)} />
      </dl>
      {card.laps && <LapsChart laps={card.laps} t={t} />}
      {card.profile && (
        <ProfileCharts
          profile={card.profile}
          distance={card.distance}
          t={t}
          routeTrimmed={routeTrimmed}
        />
      )}
    </div>
  );
}

interface MetricProps {
  label: string;
  value: string;
  note?: string;
  tone?: PaceVerdict;
}

function Metric({ label, value, note, tone }: MetricProps) {
  return (
    <div className="clearpace-card__metric">
      <dt>{label}</dt>
      <dd className="clearpace-card__value">{value}</dd>
      {note && (
        <dd className={`clearpace-card__note${tone ? ` clearpace-card__note--${tone}` : ""}`}>
          {note}
        </dd>
      )}
    </div>
  );
}

/**
 * One bar per lap: width is its distance, height its speed; the band is the target pace.
 * Pointing at (or tapping) a bar shows that lap in the caption.
 */
function LapsChart({ laps, t }: { laps: LapChart; t: Translate }) {
  const [shown, setShown] = useState<number | undefined>(undefined);
  const y = (speed: number) =>
    CHART_HEIGHT - ((speed - laps.minSpeed) / (laps.maxSpeed - laps.minSpeed)) * CHART_HEIGHT;
  const { target } = laps;
  const label = target
    ? t(target.laps === "fast" ? "card.laps-fast" : "card.laps-all", {
        count: target.onTarget,
        total: target.of,
      })
    : t("card.laps-plain", { total: laps.bars.length });
  const lap = shown === undefined ? undefined : laps.bars[shown];
  const caption =
    lap && shown !== undefined
      ? t("card.lap", { n: shown + 1, distance: lap.distance, pace: lap.pace })
      : label;
  let x = 0;
  return (
    <figure className="clearpace-card__laps">
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={label}
        onPointerLeave={(event) => {
          // A tap ends with a pointer leave on touch screens; keep the tapped lap shown there.
          if (event.pointerType === "mouse") setShown(undefined);
        }}
      >
        {laps.band && (
          <rect
            className="clearpace-card__band"
            x={0}
            width={CHART_WIDTH}
            y={y(laps.band[1])}
            height={y(laps.band[0]) - y(laps.band[1])}
          />
        )}
        {laps.bars.map((bar, i) => {
          const width = bar.share * CHART_WIDTH;
          const left = x;
          x += width;
          return (
            <rect
              key={i}
              className={[
                "clearpace-card__bar",
                bar.onTarget ? "clearpace-card__bar--on" : "",
                shown === i ? "clearpace-card__bar--shown" : "",
              ].join(" ")}
              onPointerEnter={() => setShown(i)}
              x={left + BAR_GAP / 2}
              width={Math.max(width - BAR_GAP, BAR_GAP)}
              y={y(bar.speed)}
              height={CHART_HEIGHT - y(bar.speed)}
            />
          );
        })}
      </svg>
      <figcaption className="clearpace-card__caption" aria-live="polite">
        {caption}
      </figcaption>
    </figure>
  );
}
