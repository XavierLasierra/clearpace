/**
 * Upper edges of zones 1 to 4 as shares of threshold heart rate; zone 5 is at or above
 * threshold. Joe Friel's running zones, with his three zone-5 bands kept as one.
 */
const ZONE_TOPS = [0.85, 0.9, 0.95, 1] as const;

export const ZONE_COUNT = ZONE_TOPS.length + 1;

/** Heart-rate range of each zone in bpm, lowest zone first; the outer ends are open. */
export type ZoneBounds = ReadonlyArray<readonly [low: number, high: number]>;

/** Five zones from threshold heart rate, or undefined when it is not set. */
export function hrZones(thresholdBpm: number | undefined): ZoneBounds | undefined {
  if (thresholdBpm === undefined || !Number.isFinite(thresholdBpm) || thresholdBpm <= 0) {
    return undefined;
  }
  const edges = ZONE_TOPS.map((share) => Math.round(share * thresholdBpm));
  return [0, ...edges].map((low, i) => [low, edges[i] ?? Infinity] as const);
}

/** Zone index (0 for zone 1) of a heart rate: a zone runs from its low edge up to its high one. */
export function zoneOf(bpm: number, zones: ZoneBounds): number {
  const index = zones.findIndex(([, high]) => bpm < high);
  return index === -1 ? zones.length - 1 : index;
}

/** Seconds in each zone, from seconds spent at each heart rate. */
export function timeInZones(hrSeconds: ReadonlyMap<number, number>, zones: ZoneBounds): number[] {
  const seconds = zones.map(() => 0);
  for (const [bpm, secs] of hrSeconds) {
    const zone = zoneOf(bpm, zones);
    seconds[zone] = (seconds[zone] ?? 0) + secs;
  }
  return seconds;
}
