import { type ActivityProfile, profileReadout, type Series, type Translate } from "@clearpace/core";
import { type KeyboardEvent, type PointerEvent, type ReactNode, useState } from "preact/compat";

/** Drawing units: every chart along the run is this wide; lines keep 2px with any width. */
const WIDTH = 100;
const HEIGHT = 30;
/** Arrow keys move the readout this share of the run. */
const KEY_STEP = 0.01;

interface ProfileChartsProps {
  profile: ActivityProfile;
  distance: string;
  t: Translate;
}

/**
 * Pace, heart rate and elevation along the run, one chart each on the same distance axis (one
 * scale per chart, never two), with one readout for the point under the pointer. Then time in
 * zones and the route's shape.
 */
export function ProfileCharts({ profile, distance, t }: ProfileChartsProps) {
  const [shown, setShown] = useState<number | undefined>(undefined);

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width <= 0) return;
    setShown(nearest(profile.at, (event.clientX - box.left) / box.width));
  };
  const step = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    const direction = keys[event.key];
    if (direction === undefined) return;
    event.preventDefault();
    const from = shown === undefined ? 0 : (profile.at[shown] ?? 0);
    setShown(nearest(profile.at, Math.min(1, Math.max(0, from + direction * KEY_STEP))));
  };

  const caption =
    shown === undefined ? t("card.profile.summary", { distance }) : readout(profile, shown, t);
  const cursor = shown === undefined ? undefined : (profile.at[shown] ?? 0) * WIDTH;
  const { hr, altitude, zones, route, routeOff } = profile;

  return (
    <div className="clearpace-card__profile">
      <figure className="clearpace-card__charts">
        <div
          className="clearpace-card__track"
          role="group"
          tabIndex={0}
          aria-label={t("card.profile")}
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={(event) => {
            // A tap ends with a pointer leave on touch screens; keep the tapped point shown there.
            if (event.pointerType === "mouse") setShown(undefined);
          }}
          onKeyDown={step}
          onBlur={() => setShown(undefined)}
        >
          <Chart label={t("activity.pace")} cursor={cursor}>
            <path className="clearpace-card__line" d={linePath(profile.at, profile.speed)} />
          </Chart>
          {hr && (
            <Chart label={t("card.profile.hr-label")} cursor={cursor}>
              {hr.zones?.map(([low, high], i) => {
                const top = y(Math.min(high, hr.max), hr);
                const bottom = y(Math.max(low, hr.min), hr);
                return bottom > top ? (
                  <rect
                    key={i}
                    className={`clearpace-card__zone-band clearpace-zone-${i + 1}`}
                    x={0}
                    width={WIDTH}
                    y={top}
                    height={bottom - top}
                  />
                ) : null;
              })}
              <path className="clearpace-card__line" d={linePath(profile.at, hr)} />
            </Chart>
          )}
          {altitude && (
            <Chart
              label={t(altitude.estimated ? "card.elevation-estimated" : "card.elevation", {
                gain: altitude.gain_m,
              })}
              cursor={cursor}
            >
              <path className="clearpace-card__area" d={areaPath(profile.at, altitude)} />
            </Chart>
          )}
        </div>
        <figcaption className="clearpace-card__caption" aria-live="polite">
          {caption}
        </figcaption>
      </figure>
      {(zones || route || routeOff) && (
        <div className="clearpace-card__extras">
          {zones && (
            <figure className="clearpace-card__zones">
              <figcaption className="clearpace-card__chart-label">{t("card.zones")}</figcaption>
              <div className="clearpace-card__zone-bar" aria-hidden="true">
                {zones.map((zone) =>
                  zone.share > 0 ? (
                    <span
                      key={zone.zone}
                      className={`clearpace-zone-${zone.zone}`}
                      style={{ flexGrow: zone.share }}
                    />
                  ) : null
                )}
              </div>
              <table className="clearpace-card__zone-table">
                <tbody>
                  {zones.map((zone) => (
                    <tr key={zone.zone}>
                      <th scope="row">
                        <span className={`clearpace-card__swatch clearpace-zone-${zone.zone}`} />
                        {t("card.zone", { zone: zone.zone })}
                      </th>
                      <td>{zone.range}</td>
                      <td>{zone.time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </figure>
          )}
          {route && (
            <figure className="clearpace-card__route">
              <svg
                viewBox={`0 0 ${route.width} ${route.height}`}
                role="img"
                aria-label={t("card.route")}
              >
                <path
                  className="clearpace-card__line"
                  d={route.points.map(([x, py], i) => `${i === 0 ? "M" : "L"}${x},${py}`).join("")}
                />
              </svg>
              {route.trimmed && (
                <figcaption className="clearpace-card__fine-print">
                  {t("card.route.trimmed")}
                </figcaption>
              )}
            </figure>
          )}
          {routeOff && (
            <p className="clearpace-card__route-off clearpace-card__fine-print">
              {t("card.route.off")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Chart({
  label,
  cursor,
  children,
}: {
  label: string;
  cursor: number | undefined;
  children: ReactNode;
}) {
  return (
    <div className="clearpace-card__chart">
      <span className="clearpace-card__chart-label">{label}</span>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        {children}
        {cursor !== undefined && (
          <line className="clearpace-card__cursor" x1={cursor} x2={cursor} y1={0} y2={HEIGHT} />
        )}
      </svg>
    </div>
  );
}

function readout(profile: ActivityProfile, index: number, t: Translate): string {
  const point = profileReadout(profile, index);
  const readings = [
    point.pace ?? t("card.profile.standing"),
    ...(point.hr === undefined ? [] : [t("card.profile.hr", { hr: point.hr })]),
    ...(point.altitude === undefined
      ? []
      : [t("card.profile.altitude", { altitude: point.altitude })]),
  ];
  return t("card.profile.point", { distance: point.distance, readings: readings.join(" · ") });
}

const y = (value: number, series: Series): number =>
  HEIGHT - ((value - series.min) / (series.max - series.min || 1)) * HEIGHT;

/** A line through the series, broken where it has no value. */
function linePath(at: readonly number[], series: Series): string {
  let path = "";
  let drawing = false;
  series.values.forEach((value, i) => {
    if (value === undefined) {
      drawing = false;
      return;
    }
    path += `${drawing ? "L" : "M"}${(at[i] ?? 0) * WIDTH},${y(value, series)}`;
    drawing = true;
  });
  return path;
}

/** The line closed down to the bottom of the chart, per unbroken stretch. */
function areaPath(at: readonly number[], series: Series): string {
  const parts: string[] = [];
  let run: Array<[number, number]> = [];
  const close = () => {
    const first = run[0];
    const end = run.at(-1);
    if (first && end && run.length > 1) {
      parts.push(
        `M${first[0]},${HEIGHT}` +
          run.map(([x, py]) => `L${x},${py}`).join("") +
          `L${end[0]},${HEIGHT}Z`
      );
    }
    run = [];
  };
  series.values.forEach((value, i) => {
    if (value === undefined) close();
    else run.push([(at[i] ?? 0) * WIDTH, y(value, series)]);
  });
  close();
  return parts.join("");
}

/** Index of the point closest to a position along the run (0 to 1); `at` is ascending. */
function nearest(at: readonly number[], position: number): number {
  let low = 0;
  let high = at.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if ((at[mid] ?? 0) < position) low = mid + 1;
    else high = mid;
  }
  const before = low - 1;
  return before >= 0 && position - (at[before] ?? 0) < (at[low] ?? 0) - position ? before : low;
}
