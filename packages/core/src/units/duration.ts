import { SECONDS_PER_MINUTE } from "./units";

/** "45", "45:00" or "1:05:00" as seconds; plain numbers are minutes. */
export function parseDuration(text: string): number | undefined {
  const value = text.trim();
  if (/^\d+(\.\d+)?$/.test(value)) return Math.round(Number(value) * SECONDS_PER_MINUTE);
  // m:ss or h:mm:ss; minutes and seconds after the first part are two digits under 60.
  if (!/^\d+(:\d{2}){1,2}$/.test(value)) return undefined;
  const parts = value.split(":").map(Number);
  if (parts.slice(1).some((p) => p >= SECONDS_PER_MINUTE)) return undefined;
  return parts.reduce((total, part) => total * SECONDS_PER_MINUTE + part, 0);
}
