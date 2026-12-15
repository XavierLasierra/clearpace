import {
  encodeFit,
  type FitFixture,
  MANUFACTURER,
  SPORT,
} from "../packages/core/src/testing/fit-fixture.ts";
import { DEFAULT_ROOT } from "../packages/core/src/vault/paths.ts";

export const IMPORT_SUBPATH = [DEFAULT_ROOT, "Import"] as const;
const GARMIN_SERIAL = 3_456_789_012;
/** Sample runs loop around a public park (Retiro, Madrid), so the card has a route to draw. */
const SAMPLE_TRACK = { lat: 40.4153, lon: -3.6845, altitude_m: 650 } as const;
const INTERVAL_REPS = [
  { duration_s: 204, hr_avg: 173, hr_max: 181 },
  { duration_s: 203, hr_avg: 175, hr_max: 183 },
  { duration_s: 202, hr_avg: 176, hr_max: 184 },
  { duration_s: 205, hr_avg: 177, hr_max: 185 },
  { duration_s: 204, hr_avg: 178, hr_max: 186 },
  { duration_s: 201, hr_avg: 179, hr_max: 187 },
];

type LapSpec = FitFixture["laps"][number];

interface RunSpec {
  readonly daysAgo: number;
  readonly hour: number;
  readonly minute: number;
  readonly device: "garmin" | "coros";
  readonly kind: string;
  readonly laps: LapSpec[];
}

export interface SampleFitFile {
  readonly filename: string;
  readonly bytes: Uint8Array;
}

/** Local calendar date YYYY-MM-DD and matching UTC instant for a date `daysAgo` before `now`. */
export function localDateInfo(
  now: Date,
  daysAgo: number,
  hour = 7,
  minute = 30
): { date: string; startUtc: Date; offsetMinutes: number } {
  const local = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysAgo,
    hour,
    minute,
    0,
    0
  );
  const year = local.getFullYear();
  const month = String(local.getMonth() + 1).padStart(2, "0");
  const day = String(local.getDate()).padStart(2, "0");
  return {
    date: `${year}-${month}-${day}`,
    startUtc: local,
    offsetMinutes: -local.getTimezoneOffset(),
  };
}

function intervalLaps(): LapSpec[] {
  const laps: LapSpec[] = [{ distance_m: 2000, duration_s: 690, hr_avg: 136, hr_max: 146 }];
  for (const [index, rep] of INTERVAL_REPS.entries()) {
    laps.push({ distance_m: 800, ...rep });
    if (index < INTERVAL_REPS.length - 1) {
      laps.push({ distance_m: 400, duration_s: 150, hr_avg: 148 + (index % 3), hr_max: 162 });
    }
  }
  laps.push({ distance_m: 1800, duration_s: 630, hr_avg: 146, hr_max: 154 });
  return laps;
}

const SAMPLE_RUNS: readonly RunSpec[] = [
  {
    daysAgo: 20,
    hour: 7,
    minute: 30,
    device: "garmin",
    kind: "easy",
    laps: [{ distance_m: 7000, duration_s: 2415, hr_avg: 141, hr_max: 151 }],
  },
  {
    daysAgo: 18,
    hour: 18,
    minute: 15,
    device: "coros",
    kind: "easy",
    laps: [{ distance_m: 8000, duration_s: 2720, hr_avg: 144, hr_max: 155 }],
  },
  {
    daysAgo: 15,
    hour: 8,
    minute: 0,
    device: "garmin",
    kind: "long",
    laps: [{ distance_m: 16_000, duration_s: 5440, hr_avg: 148, hr_max: 164 }],
  },
  {
    daysAgo: 12,
    hour: 7,
    minute: 15,
    device: "coros",
    kind: "easy",
    laps: [{ distance_m: 6000, duration_s: 2100, hr_avg: 139, hr_max: 149 }],
  },
  {
    daysAgo: 10,
    hour: 18,
    minute: 30,
    device: "garmin",
    kind: "intervals",
    laps: intervalLaps(),
  },
  {
    daysAgo: 8,
    hour: 7,
    minute: 30,
    device: "coros",
    kind: "easy",
    laps: [{ distance_m: 7500, duration_s: 2580, hr_avg: 142, hr_max: 153 }],
  },
  {
    daysAgo: 5,
    hour: 18,
    minute: 0,
    device: "garmin",
    kind: "threshold",
    laps: [
      { distance_m: 2000, duration_s: 685, hr_avg: 138, hr_max: 148 },
      { distance_m: 5000, duration_s: 1405, hr_avg: 171, hr_max: 180 },
      { distance_m: 2000, duration_s: 700, hr_avg: 147, hr_max: 156 },
    ],
  },
  {
    daysAgo: 3,
    hour: 7,
    minute: 20,
    device: "coros",
    kind: "easy",
    laps: [{ distance_m: 6000, duration_s: 2070, hr_avg: 140, hr_max: 150 }],
  },
  {
    daysAgo: 1,
    hour: 8,
    minute: 30,
    device: "garmin",
    kind: "easy",
    laps: [{ distance_m: 8000, duration_s: 2760, hr_avg: 143, hr_max: 154 }],
  },
];

/** Generates 9 sample FIT runs over the last 3 weeks for a ~45-minute 10K runner. */
export function buildSampleRuns(now: Date = new Date()): SampleFitFile[] {
  return SAMPLE_RUNS.map((spec) => {
    const { date, startUtc, offsetMinutes } = localDateInfo(
      now,
      spec.daysAgo,
      spec.hour,
      spec.minute
    );
    const bytes = encodeFit({
      manufacturer: MANUFACTURER[spec.device],
      ...(spec.device === "garmin" ? { serial: GARMIN_SERIAL } : {}),
      sport: SPORT.running,
      startUtc,
      offsetMinutes,
      laps: spec.laps,
      records: SAMPLE_TRACK,
    });
    return {
      filename: `${date}-${spec.device}-${spec.kind}.fit`,
      bytes,
    };
  });
}
