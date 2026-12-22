import { FitBaseType, FitEncoder } from "fit-file-parser/encoder";

/** FIT manufacturer ids from the FIT profile. */
export const MANUFACTURER = { garmin: 1, coros: 294 } as const;
/** FIT sport ids from the FIT profile. */
export const SPORT = { running: 1, cycling: 2, training: 10 } as const;
/** FIT sub-sport ids from the FIT profile. */
const SUB_SPORT = { generic: 0, strength_training: 20 } as const;

const SCALE_TIME = 1000;
const SCALE_DISTANCE = 100;

export interface FitFixture {
  manufacturer: number;
  serial?: number;
  sport: number;
  subSport?: number;
  startUtc: Date;
  /** Device clock offset in minutes, written to the activity message. */
  offsetMinutes?: number;
  laps: Array<{ distance_m: number; duration_s: number; hr_avg?: number; hr_max?: number }>;
  /**
   * Writes one record per second along a loop that starts and ends at this point, as a watch
   * does; without it the file has laps and a session only.
   */
  records?: RecordTrack;
  /** Lists a barometer among the devices, with this total climb in the session. */
  readonly barometerAscent_m?: number;
}

interface RecordTrack {
  /** Start of the loop in degrees. */
  readonly lat: number;
  readonly lon: number;
  /** Altitude at the start in metres; the loop climbs and descends around it. */
  readonly altitude_m: number;
}

const SCALE_SPEED = 1000;
const ALTITUDE_SCALE = 5;
const ALTITUDE_OFFSET = 500;
const SEMICIRCLES_PER_DEGREE = 2 ** 31 / 180;
const METRES_PER_DEGREE = 111_320;
const HILL_AMPLITUDE_M = 15;
const HR_WAVE_BPM = 3;
const SOURCE_TYPE_LOCAL = 5;
const LOCAL_DEVICE_BAROMETER = 4;

const u32 = (number: number, value: number) => ({
  number,
  size: 4,
  baseType: FitBaseType.Uint32,
  value,
});
const u16 = (number: number, value: number) => ({
  number,
  size: 2,
  baseType: FitBaseType.Uint16,
  value,
});
const u8 = (number: number, value: number) => ({
  number,
  size: 1,
  baseType: FitBaseType.Uint8,
  value,
});
const s32 = (number: number, value: number) => ({
  number,
  size: 4,
  baseType: FitBaseType.Sint32,
  value,
});
const en = (number: number, value: number) => ({
  number,
  size: 1,
  baseType: FitBaseType.Enum,
  value,
});

/** Encodes a minimal activity file: file_id, laps, one session and the activity message. */
export function encodeFit(fixture: FitFixture): Uint8Array {
  const encoder = new FitEncoder();
  const start = FitEncoder.toFitTimestamp(fixture.startUtc);
  encoder.writeMessage(
    0,
    [
      en(0, 4),
      u16(1, fixture.manufacturer),
      u16(2, 1),
      ...(fixture.serial === undefined
        ? []
        : [{ number: 3, size: 4, baseType: FitBaseType.Uint32z, value: fixture.serial }]),
      u32(4, start),
    ],
    0
  );

  let cursor = start;
  let distance = 0;
  let duration = 0;
  const heartRates: number[] = [];
  let hrMax = 0;
  for (const lap of fixture.laps) {
    const end = cursor + lap.duration_s;
    encoder.writeMessage(
      19,
      [
        u32(253, end),
        u32(2, cursor),
        u32(7, lap.duration_s * SCALE_TIME),
        u32(8, lap.duration_s * SCALE_TIME),
        u32(9, Math.round(lap.distance_m * SCALE_DISTANCE)),
        u8(15, lap.hr_avg ?? 0xff),
        u8(16, lap.hr_max ?? 0xff),
      ],
      1
    );
    if (fixture.records) {
      writeRecords(encoder, fixture.records, cursor, distance, lap, totalDistance(fixture));
    }
    cursor = end;
    distance += lap.distance_m;
    duration += lap.duration_s;
    if (lap.hr_avg !== undefined) heartRates.push(lap.hr_avg);
    hrMax = Math.max(hrMax, lap.hr_max ?? 0);
  }
  const hrAvg =
    heartRates.length > 0
      ? Math.round(heartRates.reduce((a, b) => a + b, 0) / heartRates.length)
      : 0xff;

  encoder.writeMessage(
    18,
    [
      u32(253, cursor),
      u32(2, start),
      en(5, fixture.sport),
      en(6, fixture.subSport ?? SUB_SPORT.generic),
      u32(7, duration * SCALE_TIME),
      u32(8, duration * SCALE_TIME),
      u32(9, Math.round(distance * SCALE_DISTANCE)),
      u8(16, hrAvg),
      u8(17, hrMax || 0xff),
      u16(26, fixture.laps.length),
      ...(fixture.barometerAscent_m === undefined ? [] : [u16(22, fixture.barometerAscent_m)]),
    ],
    2
  );
  if (fixture.barometerAscent_m !== undefined) {
    encoder.writeMessage(
      23,
      [u32(253, cursor), en(25, SOURCE_TYPE_LOCAL), u8(1, LOCAL_DEVICE_BAROMETER)],
      5
    );
  }
  encoder.writeMessage(
    34,
    [
      u32(253, cursor),
      u32(0, duration * SCALE_TIME),
      u16(1, 1),
      en(2, 0),
      en(3, 26),
      en(4, 1),
      ...(fixture.offsetMinutes === undefined ? [] : [u32(5, cursor + fixture.offsetMinutes * 60)]),
    ],
    3
  );
  return encoder.close();
}

const totalDistance = (fixture: FitFixture): number =>
  fixture.laps.reduce((sum, lap) => sum + lap.distance_m, 0);

/**
 * One record a second through a lap: steady speed, heart rate around the lap's average, and a
 * position on a circle whose circumference is the whole run, so the track ends where it began.
 */
function writeRecords(
  encoder: FitEncoder,
  track: RecordTrack,
  lapStart: number,
  distanceBefore: number,
  lap: FitFixture["laps"][number],
  runDistance: number
): void {
  const speed = lap.distance_m / lap.duration_s;
  const radius = runDistance / (2 * Math.PI);
  const metresPerLonDegree = METRES_PER_DEGREE * Math.cos((track.lat * Math.PI) / 180);
  for (let second = 0; second < lap.duration_s; second++) {
    const distance = distanceBefore + speed * second;
    const angle = (distance / runDistance) * 2 * Math.PI;
    const north = radius * (1 - Math.cos(angle));
    const east = radius * Math.sin(angle);
    const lat = track.lat + north / METRES_PER_DEGREE;
    const lon = track.lon + east / metresPerLonDegree;
    const altitude = track.altitude_m + HILL_AMPLITUDE_M * Math.sin(angle);
    const hr =
      lap.hr_avg === undefined ? undefined : lap.hr_avg + HR_WAVE_BPM * Math.sin(second / 30);
    encoder.writeMessage(
      20,
      [
        u32(253, lapStart + second),
        s32(0, Math.round(lat * SEMICIRCLES_PER_DEGREE)),
        s32(1, Math.round(lon * SEMICIRCLES_PER_DEGREE)),
        u16(2, Math.round((altitude + ALTITUDE_OFFSET) * ALTITUDE_SCALE)),
        u8(3, hr === undefined ? 0xff : Math.round(hr)),
        u32(5, Math.round(distance * SCALE_DISTANCE)),
        u16(6, Math.round(speed * SCALE_SPEED)),
      ],
      4
    );
  }
}

/** A 3-lap Garmin run in Madrid winter time (UTC+1), 7:30 local. */
export const garminRun = (): Uint8Array =>
  encodeFit({
    manufacturer: MANUFACTURER.garmin,
    serial: 3456789012,
    sport: SPORT.running,
    startUtc: new Date("2026-12-15T06:30:00Z"),
    offsetMinutes: 60,
    laps: [
      { distance_m: 1000, duration_s: 330, hr_avg: 140, hr_max: 150 },
      { distance_m: 1000, duration_s: 230, hr_avg: 170, hr_max: 181 },
      { distance_m: 1000, duration_s: 340, hr_avg: 150, hr_max: 160 },
    ],
  });

/** A 40-minute Garmin strength workout at 18:00 Madrid time; the watch records sets as laps. */
export const garminStrength = (): Uint8Array =>
  encodeFit({
    manufacturer: MANUFACTURER.garmin,
    serial: 3456789012,
    sport: SPORT.training,
    subSport: SUB_SPORT.strength_training,
    startUtc: new Date("2026-12-15T17:00:00Z"),
    offsetMinutes: 60,
    laps: [
      { distance_m: 0, duration_s: 1200, hr_avg: 110, hr_max: 140 },
      { distance_m: 0, duration_s: 1200, hr_avg: 115, hr_max: 145 },
    ],
  });
