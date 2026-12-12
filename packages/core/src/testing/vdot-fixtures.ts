/**
 * VDOT reference points (TSK-003): race times for whole VDOT values from the tables in
 * Daniels' Running Formula, each checked against the Daniels and Gilbert (1979) equations
 * to within 0.1 VDOT. Facts used as test expectations only; the tables are not shipped.
 */
export interface VdotPoint {
  readonly vdot: number;
  readonly distance_m: number;
  readonly time_s: number;
}

const DISTANCES_M = [5000, 10_000, 21_097.5, 42_195] as const;

/** h:mm:ss or mm:ss to seconds. */
function clock(text: string): number {
  return text.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

type Row = readonly [vdot: number, k5: string, k10: string, half: string, marathon?: string];

const TABLE: readonly Row[] = [
  [30, "30:40", "63:46", "2:21:04", "4:49:17"],
  [35, "27:00", "56:03", "2:04:13", "4:16:03"],
  [40, "24:08", "50:03", "1:50:59", "3:49:45"],
  [45, "21:50", "45:16", "1:40:20", "3:28:26"],
  [50, "19:57", "41:21", "1:31:35", "3:10:49"],
  [55, "18:22", "38:06", "1:24:18", "2:56:01"],
  [60, "17:03", "35:22", "1:18:09", "2:43:25"],
  [65, "15:54", "33:01", "1:12:53", "2:32:35"],
  [70, "14:55", "31:00", "1:08:21", "2:23:10"],
  [75, "14:03", "29:14", "1:04:23"],
];

export const VDOT_POINTS: readonly VdotPoint[] = TABLE.flatMap(([vdot, ...times]) =>
  DISTANCES_M.flatMap((distance_m, i) => {
    const time = times[i];
    return time === undefined ? [] : [{ vdot, distance_m, time_s: clock(time) }];
  })
);

/** Agreed tolerance for TSK-005: computed VDOT within this of the table value. */
export const VDOT_TOLERANCE = 0.15;

/**
 * Training paces for VDOT 50, s/km, as Daniels-based calculators and table reproductions
 * agree (searched 2026-12-12; the owner checks them against Table 5.2 of the book). Through
 * the Daniels and Gilbert oxygen-cost equation they sit at about 63–73% (easy), 82% (M),
 * 88% (T), 97% (I) and 107% (R) of VO2max.
 */
export const PACES_VDOT_50 = {
  vdot: 50,
  /** [slow end, fast end], like TrainingPaces. */
  easy_s_per_km: [clock("5:34"), clock("4:56")],
  marathon_s_per_km: clock("4:31"),
  threshold_s_per_km: clock("4:15"),
  interval_s_per_km: clock("3:55"),
  repetition_s_per_km: clock("3:37"),
} as const;

/** Training paces may differ from the reference by this many seconds per km. */
export const PACE_TOLERANCE_S_PER_KM = 3;
