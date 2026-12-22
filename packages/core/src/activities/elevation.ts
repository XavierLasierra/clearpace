import type { RoutePoint } from "./streams";

/** Points of the run this close together are the same spot, allowing for GPS error. */
const SAME_SPOT_M = 20;
/** GPS altitude can start tens of metres off; passes before this distance count for less. */
const GPS_SETTLED_M = 2500;
/** Keeps a spot passed only at the very start from weighing nothing. */
const MIN_PASS_WEIGHT = 0.0001;

/**
 * GPS altitude drifts by 10 m or more within a few hundred metres, so without a barometer it is
 * averaged over this distance. Shorter hills are lost with the noise.
 */
export const GPS_ALTITUDE_WINDOW_M = 500;
/**
 * A rise counts as climbing once it reaches this height; smaller ones are noise. Strava asks for
 * 10 m without a barometer, but the smoothing here already takes out most of what that is for, and
 * 10 m would read a gently rolling run as flat.
 */
export const MIN_CLIMB_M = { gps: 3, barometer: 2 } as const;

type Altitudes = ReadonlyArray<number | undefined>;

const mean = (values: readonly number[]): number =>
  values.reduce((sum, v) => sum + v, 0) / values.length;

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return mean(sorted.slice(Math.ceil(half) - 1, Math.floor(half) + 1));
};

/**
 * Gives a spot the run passes more than once (out and back, laps) one altitude: the mean of its
 * passes, weighted towards the later ones, since GPS altitude settles as the run goes on.
 */
export function matchRepeatedSpots(
  distance_m: readonly number[],
  altitudes: Altitudes,
  route: readonly RoutePoint[]
): Array<number | undefined> {
  const spots = positionsAt(distance_m, route);
  const weights = distance_m.map((d) =>
    Math.max(MIN_PASS_WEIGHT, Math.min(1, d / GPS_SETTLED_M) ** 2)
  );
  return altitudes.map((altitude, i) => {
    const here = spots[i];
    if (altitude === undefined || !here) return altitude;
    let sum = 0;
    let total = 0;
    altitudes.forEach((other, j) => {
      const there = spots[j];
      if (other === undefined || !there) return;
      if (Math.hypot(here.east_m - there.east_m, here.north_m - there.north_m) > SAME_SPOT_M) {
        return;
      }
      const weight = weights[j] ?? 0;
      sum += weight * other;
      total += weight;
    });
    return total > 0 ? sum / total : altitude;
  });
}

/** Where the run was at each distance (ascending), on the line between route points. */
function positionsAt(
  distance_m: readonly number[],
  route: readonly RoutePoint[]
): Array<Pick<RoutePoint, "east_m" | "north_m"> | undefined> {
  let next = 0;
  return distance_m.map((d) => {
    while (next < route.length - 1 && (route[next]?.distance_m ?? 0) < d) next++;
    const after = route[next];
    const before = route[next - 1] ?? after;
    if (!before || !after) return undefined;
    const length = after.distance_m - before.distance_m;
    const share = length > 0 ? Math.min(1, (d - before.distance_m) / length) : 0;
    return {
      east_m: before.east_m + share * (after.east_m - before.east_m),
      north_m: before.north_m + share * (after.north_m - before.north_m),
    };
  });
}

/** Median, then mean, over the window: the median drops spikes, the mean evens out the steps. */
export function smoothGpsAltitude(
  distance_m: readonly number[],
  altitudes: Altitudes
): Array<number | undefined> {
  const over = (values: Altitudes, reduce: (near: readonly number[]) => number) =>
    values.map((value, i) => {
      if (value === undefined) return undefined;
      const centre = distance_m[i] ?? 0;
      const near = values.filter(
        (v, j): v is number =>
          v !== undefined && Math.abs((distance_m[j] ?? 0) - centre) <= GPS_ALTITUDE_WINDOW_M / 2
      );
      return reduce(near);
    });
  return over(over(altitudes, median), mean);
}

/** Total of the rises of at least `minClimb_m`, each from its lowest to its highest point. */
export function climbOf(altitudes: Altitudes, minClimb_m: number): number {
  let total = 0;
  let low = Infinity;
  let high = -Infinity;
  let climbing = false;
  for (const altitude of altitudes) {
    if (altitude === undefined) continue;
    if (climbing) {
      high = Math.max(high, altitude);
      if (high - altitude >= minClimb_m) {
        total += high - low;
        low = altitude;
        climbing = false;
      }
    } else {
      low = Math.min(low, altitude);
      if (altitude - low >= minClimb_m) {
        high = altitude;
        climbing = true;
      }
    }
  }
  return Math.round(climbing ? total + high - low : total);
}
