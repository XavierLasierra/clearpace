import type { PlanNote, SessionNote, ActivityNote } from "../vault/schema";

export const plan: PlanNote = {
  clearpace: 1,
  kind: "plan",
  id: "half-marathon-2027",
  name: "Half Marathon 2027",
  race_distance: "half",
  race_date: "2027-02-14",
  goal_time_s: 5220,
  method: "hand-written",
  authored: "user",
};

export const session: SessionNote = {
  clearpace: 1,
  kind: "session",
  plan: "half-marathon-2027",
  date: "2026-12-15",
  type: "intervals",
  title: "5x1000m @ 3:50, 90s jog",
  target_distance_m: 10000,
  target_pace_min_s_per_km: 225,
  target_pace_max_s_per_km: 235,
  authored: "user",
  status: "planned",
};

export const activity: ActivityNote = {
  clearpace: 1,
  kind: "activity",
  date: "2026-12-15",
  start: "2026-12-15T07:30:00+01:00",
  distance_m: 10120,
  duration_s: 2700,
  pace_s_per_km: 266.8,
  hr_avg_bpm: 158,
  hr_max_bpm: 181,
  laps: 12,
  origin: "fit",
  source_id: "garmin-123456789",
};
