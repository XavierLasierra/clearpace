import {
  estimateProfile,
  fillMissingLoads,
  formatDuration,
  type NoteIndex,
  type RecentRace,
  seconds,
} from "@clearpace/core";
import { localToday } from "@/local-date";
import type ClearPacePlugin from "@/main";
import { emptyFieldEstimates, hasRace, profileFrom } from "./settings";

/** Fills in the runner profile from the runs, and the runs' training load from the profile. */
export class ProfileService {
  constructor(private readonly plugin: ClearPacePlugin) {}

  /** Estimates the profile fields left empty from the runs, when the runner asks for it. */
  async fillProfile(): Promise<void> {
    const { plugin } = this;
    const index = await plugin.readyIndex();
    const { hrMaxBpm } = plugin.settings;
    const estimate = estimateProfile(
      index.activities().map(([, activity]) => activity),
      localToday(),
      hrMaxBpm > 0 ? hrMaxBpm : undefined
    );
    const changes = emptyFieldEstimates(plugin.settings, estimate);
    if (Object.keys(changes).length === 0) {
      plugin.notify(plugin.t("settings.profile.fill.nothing"));
      return;
    }
    await plugin.updateSettings(changes);
    plugin.notify(
      plugin.t(
        hasRace(plugin.settings) ? "settings.profile.fill.done" : "settings.profile.fill.no-race"
      )
    );
  }

  /** Alerts and recalculation need a race too, so an empty profile takes one a new plan used. */
  async saveFirstRace({ distance, time_s }: RecentRace): Promise<void> {
    if (hasRace(this.plugin.settings)) return;
    await this.plugin.updateSettings({
      raceDistance: distance,
      raceTime: formatDuration(seconds(time_s)),
    });
  }

  /** Gives runs imported before the profile was filled in their training load. */
  async fillLoads(): Promise<void> {
    const { plugin } = this;
    let index: NoteIndex;
    try {
      index = await plugin.readyIndex();
    } catch {
      return; // The training view already shows why the index failed; the next start tries again.
    }
    const count = await fillMissingLoads(plugin.store, index, profileFrom(plugin.settings));
    if (count > 0) plugin.notify(plugin.t("settings.profile.load-filled", { count }));
  }
}
