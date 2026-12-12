declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

/** All stored values are SI: metres and seconds. Kilometres exist only at the display edge. */
export type Metres = Brand<number, "Metres">;
export type Seconds = Brand<number, "Seconds">;
export type SecondsPerKm = Brand<number, "SecondsPerKm">;

export const METRES_PER_KM = 1000;
export const SECONDS_PER_MINUTE = 60;
export const SECONDS_PER_HOUR = 3600;

function nonNegative(value: number, unit: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`Expected a finite, non-negative ${unit}, got ${value}`);
  }
  return value;
}

export const metres = (value: number): Metres => nonNegative(value, "distance") as Metres;
export const seconds = (value: number): Seconds => nonNegative(value, "duration") as Seconds;
export const secondsPerKm = (value: number): SecondsPerKm =>
  nonNegative(value, "pace") as SecondsPerKm;

export const kilometres = (km: number): Metres => metres(km * METRES_PER_KM);

/** Average pace over a distance; undefined for a zero distance. */
export function paceOf(distance: Metres, duration: Seconds): SecondsPerKm | undefined {
  if (distance === 0) return undefined;
  return secondsPerKm((duration / distance) * METRES_PER_KM);
}

/** "12.3 km" */
export function formatKm(distance: Metres, fractionDigits = 1): string {
  return `${(distance / METRES_PER_KM).toFixed(fractionDigits)} km`;
}

/** "4:07 /km"; seconds are rounded, so 247.6 reads 4:08. */
export function formatPace(pace: SecondsPerKm): string {
  const total = Math.round(pace);
  const minutes = Math.floor(total / SECONDS_PER_MINUTE);
  const rest = total % SECONDS_PER_MINUTE;
  return `${minutes}:${String(rest).padStart(2, "0")} /km`;
}

/** "45:12" under an hour, "1:27:00" from an hour. */
export function formatDuration(duration: Seconds): string {
  const total = Math.round(duration);
  const hours = Math.floor(total / SECONDS_PER_HOUR);
  const minutes = Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const rest = total % SECONDS_PER_MINUTE;
  const mm = String(minutes).padStart(hours > 0 ? 2 : 1, "0");
  const ss = String(rest).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}
