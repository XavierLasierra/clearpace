import type { MessageKey, Vars } from "../i18n/translator";
import {
  formatDuration,
  formatKm,
  METRES_PER_KM,
  metres,
  SECONDS_PER_MINUTE,
  seconds,
} from "../units/units";

const VO2_BASE = 4.6;
const VO2_LINEAR = 0.182258;
const VO2_QUADRATIC = 0.000104;

const FRACTION_ASYMPTOTE = 0.8;
const FRACTION_SLOW_WEIGHT = 0.1894393;
const FRACTION_SLOW_DECAY = 0.012778;
const FRACTION_FAST_WEIGHT = 0.2989558;
const FRACTION_FAST_DECAY = 0.1932605;

const MARATHON_M = 42_195;

const MIN_SPEED_M_PER_MIN = 50;
const MAX_SPEED_M_PER_MIN = 1000;
const BISECTION_TOLERANCE_S = 0.01;
const MAX_BRACKET_STEPS = 50;

const RIEGEL_EXPONENT = 1.06;

const EASY_SLOW_SHARE = 0.63;
const EASY_FAST_SHARE = 0.73;
/** Threshold pace costs this share of VDOT; the load metric (D-016) builds on it. */
export const THRESHOLD_SHARE = 0.88;
const INTERVAL_SHARE = 0.975;
const REPETITION_SHARE = 1.07;

const ONE_DECIMAL_FACTOR = 10;

/** How a number was computed, for the UI: t(explain.key, explain.vars). */
export interface Explanation {
  readonly key: MessageKey;
  readonly vars: Vars;
}

export interface Explained<T> {
  readonly value: T;
  readonly explain: Explanation;
}

export interface TrainingPaces {
  /** [slow end, fast end], s/km. */
  readonly easy_s_per_km: readonly [number, number];
  readonly marathon_s_per_km: number;
  readonly threshold_s_per_km: number;
  readonly interval_s_per_km: number;
  readonly repetition_s_per_km: number;
}

function requirePositive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`Expected a finite, positive ${label}, got ${value}.`);
  }
  return value;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * ONE_DECIMAL_FACTOR) / ONE_DECIMAL_FACTOR;
}

function computeVdot(distance_m: number, time_s: number): number {
  const minutes = time_s / SECONDS_PER_MINUTE;
  const speed = distance_m / minutes;
  return vo2Cost(speed) / sustainableFraction(minutes);
}

function paceForShare(vdot: number, share: number): number {
  return (METRES_PER_KM / speedForVo2(share * vdot)) * SECONDS_PER_MINUTE;
}

/** Oxygen cost of running at a speed (m/min), ml/kg/min: -4.60 + 0.182258v + 0.000104v². */
export function vo2Cost(speed_m_per_min: number): number {
  requirePositive(speed_m_per_min, "speed");
  return -VO2_BASE + VO2_LINEAR * speed_m_per_min + VO2_QUADRATIC * speed_m_per_min ** 2;
}

/** Share of VO2max sustainable for a race of t minutes: 0.8 + 0.1894393e^(-0.012778t) + 0.2989558e^(-0.1932605t). */
export function sustainableFraction(minutes: number): number {
  requirePositive(minutes, "duration");
  return (
    FRACTION_ASYMPTOTE +
    FRACTION_SLOW_WEIGHT * Math.exp(-FRACTION_SLOW_DECAY * minutes) +
    FRACTION_FAST_WEIGHT * Math.exp(-FRACTION_FAST_DECAY * minutes)
  );
}

/** Speed (m/min) whose oxygen cost is vo2: the positive root of the vo2Cost quadratic. */
export function speedForVo2(vo2: number): number {
  requirePositive(vo2, "VO2");
  const discriminant = VO2_LINEAR ** 2 + 4 * VO2_QUADRATIC * (VO2_BASE + vo2);
  return (-VO2_LINEAR + Math.sqrt(discriminant)) / (2 * VO2_QUADRATIC);
}

/** VDOT from a race: vo2Cost(distance / time) / sustainableFraction(time). */
export function vdotFromRace(distance_m: number, time_s: number): Explained<number> {
  requirePositive(distance_m, "distance");
  requirePositive(time_s, "time");
  const minutes = time_s / SECONDS_PER_MINUTE;
  const value = computeVdot(distance_m, time_s);
  // Below about 25 m/min the oxygen-cost line goes negative, and tiny times overflow.
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`No VDOT for ${distance_m} m in ${time_s} s: not a running pace.`);
  }
  return {
    value,
    explain: {
      key: "pace.explain.vdot",
      vars: { vdot: roundOneDecimal(value), minutes: roundOneDecimal(minutes) },
    },
  };
}

/** Race time (s) for a distance at a VDOT: solve vdotFromRace(distance, t) = vdot for t. */
export function predictRaceTime(vdot: number, distance_m: number): Explained<number> {
  requirePositive(vdot, "VDOT");
  requirePositive(distance_m, "distance");
  let lo = (distance_m / MAX_SPEED_M_PER_MIN) * SECONDS_PER_MINUTE;
  let hi = (distance_m / MIN_SPEED_M_PER_MIN) * SECONDS_PER_MINUTE;

  for (let step = 0; step < MAX_BRACKET_STEPS && computeVdot(distance_m, lo) < vdot; step++) {
    lo /= 2;
  }
  for (let step = 0; step < MAX_BRACKET_STEPS && computeVdot(distance_m, hi) > vdot; step++) {
    hi *= 2;
  }

  if (!(computeVdot(distance_m, lo) >= vdot && computeVdot(distance_m, hi) <= vdot)) {
    throw new RangeError(`No race time for VDOT ${vdot} over ${distance_m} m.`);
  }

  // VDOT falls strictly as race time grows, so bisection converges without derivatives.
  while (hi - lo >= BISECTION_TOLERANCE_S) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (computeVdot(distance_m, mid) > vdot) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const value = (lo + hi) / 2;
  return {
    value,
    explain: {
      key: "pace.explain.prediction",
      vars: { distance: formatKm(metres(distance_m)), vdot: roundOneDecimal(vdot) },
    },
  };
}

/** Riegel: time × (to / from)^1.06. */
export function riegelTime(time_s: number, from_m: number, to_m: number): Explained<number> {
  requirePositive(time_s, "time");
  requirePositive(from_m, "source distance");
  requirePositive(to_m, "target distance");
  const value = time_s * (to_m / from_m) ** RIEGEL_EXPONENT;
  return {
    value,
    explain: {
      key: "pace.explain.riegel",
      vars: {
        time: formatDuration(seconds(time_s)),
        to: formatKm(metres(to_m)),
        from: formatKm(metres(from_m)),
      },
    },
  };
}

export function trainingPaces(vdot: number): Explained<TrainingPaces> {
  requirePositive(vdot, "VDOT");
  const marathonTime_s = predictRaceTime(vdot, MARATHON_M).value;
  return {
    value: {
      easy_s_per_km: [paceForShare(vdot, EASY_SLOW_SHARE), paceForShare(vdot, EASY_FAST_SHARE)],
      marathon_s_per_km: marathonTime_s / (MARATHON_M / METRES_PER_KM),
      threshold_s_per_km: paceForShare(vdot, THRESHOLD_SHARE),
      interval_s_per_km: paceForShare(vdot, INTERVAL_SHARE),
      repetition_s_per_km: paceForShare(vdot, REPETITION_SHARE),
    },
    explain: {
      key: "pace.explain.paces",
      vars: { vdot: roundOneDecimal(vdot) },
    },
  };
}
