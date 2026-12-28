import type { Translate } from "../i18n/translator";
import type { RunnerProfile } from "../paces/load";
import type { RaceDistance } from "../plans/methods";
import { type TrainingState, trainingState } from "../tracking/training-state";
import type { NoteIndex } from "../vault/note-index";
import type { VaultLayout } from "../vault/paths";
import type { Store } from "../vault/store";
import type { ShareSettings } from "./share";

/** What the host gives the AI tools; read on every call, so settings apply at once. */
export interface AssistantContext {
  readonly store: Store;
  readonly layout: VaultLayout;
  readonly t: Translate;
  /** Local date, YYYY-MM-DD. */
  readonly today: string;
  readonly index: NoteIndex;
  readonly profile: RunnerProfile;
  /** Ids of alerts the runner chose to keep the plan for. */
  readonly keptAlerts: readonly string[];
  readonly share: ShareSettings;
  readonly defaultIntensity: string;
  readonly dailyNote?: (date: string) => string | undefined;
}

export interface RecentRace {
  readonly distance: RaceDistance;
  readonly time_s: number;
}

/** What `apply_change` wrote, for the host to tell the runner. */
export type AppliedChange =
  | { readonly kind: "sessions"; readonly count: number }
  | { readonly kind: "plan"; readonly sessions: number; readonly race?: RecentRace }
  | { readonly kind: "recalculation"; readonly removed: number; readonly created: number };

/** A problem the AI app can read and fix; any other error stays inside ClearPace. */
export class AssistantError extends Error {}

/**
 * The state the views show. Without heart rate shared it is worked out from pace alone, so no
 * alert gives it away.
 */
export function sharedState({
  index,
  today,
  profile,
  share,
  keptAlerts,
}: AssistantContext): TrainingState {
  const { vdot, hr_threshold_bpm: threshold } = profile;
  return trainingState(index, today, {
    profile: vdot === undefined ? {} : { vdot },
    ...(share.heartRate && threshold !== undefined ? { hrThresholdBpm: threshold } : {}),
    kept: keptAlerts,
  });
}
