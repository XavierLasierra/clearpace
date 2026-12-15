/**
 * Public test parameters for the Daniels and Gilbert (1979) equations: score grid, standard
 * road-race distances, and the documented VO2max shares used for training paces.
 */
export const FITNESS_SCORES = [30, 35, 40, 45, 50, 55, 60, 65, 70, 75] as const;

export const TEST_DISTANCES_M = [5000, 10_000, 21_097.5, 42_195] as const;

export const PACE_SHARES = {
  easySlow: 0.63,
  easyFast: 0.73,
  threshold: 0.88,
  interval: 0.975,
  repetition: 1.07,
} as const;
