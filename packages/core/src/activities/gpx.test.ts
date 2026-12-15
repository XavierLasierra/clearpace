import { describe, expect, it } from "vitest";
import { parseGpxActivity } from "./gpx";

const MADRID_WINTER = () => 60;

function gpx(type: string | undefined, points: Array<[number, number, string, number?]>): string {
  const trkpts = points
    .map(
      ([lat, lon, time, hr]) =>
        `<trkpt lat="${lat}" lon="${lon}"><ele>650</ele><time>${time}</time>${
          hr === undefined
            ? ""
            : `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>`
        }</trkpt>`
    )
    .join("\n");
  return `<?xml version="1.0"?><gpx version="1.1" creator="test"><trk><name>Run</name>${
    type === undefined ? "" : `<type>${type}</type>`
  }<trkseg>${trkpts}</trkseg></trk></gpx>`;
}

// 0.009 degrees of latitude is about 1000.75 m.
const track: Array<[number, number, string, number?]> = [
  [40.4, -3.7, "2026-12-15T06:30:00Z", 140],
  [40.409, -3.7, "2026-12-15T06:35:00Z", 150],
  [40.418, -3.7, "2026-12-15T06:40:00Z", 166],
];

describe("parseGpxActivity", () => {
  it("summarises distance, duration and heart rate", () => {
    const run = parseGpxActivity(gpx("running", track), MADRID_WINTER);
    expect(run).toMatchObject({
      type: "run",
      start: "2026-12-15T07:30:00+01:00",
      date: "2026-12-15",
      duration_s: 600,
      hr_avg_bpm: 152,
      hr_max_bpm: 166,
      laps: [],
      origin: "gpx",
    });
    expect(run.distance_m).toBeCloseTo(2001.5, 0);
  });

  it("treats a missing type as a run and other types as not", () => {
    expect(parseGpxActivity(gpx(undefined, track), MADRID_WINTER).type).toBe("run");
    expect(parseGpxActivity(gpx("cycling", track), MADRID_WINTER)).toMatchObject({
      type: undefined,
      sport: "cycling",
    });
  });

  it("gives the same id to the same file", () => {
    const text = gpx("running", track);
    expect(parseGpxActivity(text).sourceId).toBe(parseGpxActivity(text).sourceId);
  });

  it("rejects tracks with fewer than two timed points", () => {
    expect(() => parseGpxActivity(gpx("running", track.slice(0, 1)))).toThrow(/fewer than two/);
  });
});
