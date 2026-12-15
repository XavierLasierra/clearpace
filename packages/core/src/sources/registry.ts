import { garminSource } from "./garmin";
import type { ActivitySource } from "./source";

/** Every service ClearPace can connect to, in the order they are offered. */
export const SOURCES: readonly ActivitySource[] = [garminSource];

export function sourceById(id: string): ActivitySource | undefined {
  return SOURCES.find((source) => source.id === id);
}
