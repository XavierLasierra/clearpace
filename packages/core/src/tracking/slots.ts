import type { MessageKey } from "../i18n/translator";
import type { ActivityNote, SessionSlot } from "../vault/schema";

export const SLOT_LABEL: Record<SessionSlot, MessageKey> = {
  morning: "slot.morning",
  afternoon: "slot.afternoon",
};

const NOON = 12;
const HOUR_START = 11;
const HOUR_END = 13;

/** The slot an activity was done in, from its local start time; undefined without one. */
export function activitySlot(activity: ActivityNote): SessionSlot | undefined {
  if (activity.start === undefined) return undefined;
  // `start` is written in local time with its offset, so the hour is the local hour.
  const hour = Number(activity.start.slice(HOUR_START, HOUR_END));
  return hour < NOON ? "morning" : "afternoon";
}
