import {
  errorMessage,
  formatDuration,
  type GeneratedPlan,
  parseDuration,
  PlanExistsError,
  seconds,
  writeGeneratedPlan,
  writeMethodNotes,
} from "@clearpace/core";
import { dailyNoteLinker } from "@/daily-notes";
import { localToday } from "@/local-date";
import { hasRace, INTENSITY_IDS, INTENSITY_SHORT_LABEL } from "@/settings/settings";
import type ClearPacePlugin from "@/main";
import { NewPlanModal } from "./new-plan-modal";
import type { RecentRace } from "./NewPlanForm";

/** "New plan": collects the generator's inputs and writes the plan notes. */
export class NewPlanService {
  constructor(private readonly plugin: ClearPacePlugin) {}

  open(): void {
    const { plugin } = this;
    const { settings } = plugin;
    new NewPlanModal(
      plugin.app,
      plugin,
      {
        startDate: localToday(),
        intensity: settings.defaultIntensity,
        intensities: INTENSITY_IDS.map((id) => ({
          id,
          label: plugin.t(INTENSITY_SHORT_LABEL[id]),
        })),
        recentDistance: settings.raceDistance,
        recentTime: settings.raceTime,
      },
      (plan, race) => this.create(plan, race)
    ).open();
  }

  /** Writes the plan; returns a message to show in the form when it cannot. */
  private async create(plan: GeneratedPlan, race: RecentRace): Promise<string | undefined> {
    const { plugin } = this;
    const { t } = plugin;
    let result: { planPath: string; created: number };
    try {
      const store = plugin.store;
      const layout = plugin.layout;
      result = await writeGeneratedPlan(
        store,
        layout,
        await plugin.readyIndex(),
        plan,
        t,
        dailyNoteLinker(plugin.app)
      );
    } catch (error) {
      if (error instanceof PlanExistsError) return t("plan-new.exists");
      return t("plan-new.failed", {
        reason: errorMessage(error),
      });
    }
    // The plan exists now: whatever happens next, the form closes. The method notes the
    // sessions link to are copied after it; ones already there (perhaps edited) are kept.
    await writeMethodNotes(plugin.store, plugin.layout);
    this.saveRace(race);
    plugin.notify(t("plan-new.done", { sessions: result.created }), "long");
    plugin.matcher.schedule();
    void plugin.app.workspace.openLinkText(result.planPath, "", false).catch(() => undefined);
    return undefined;
  }

  /** Alerts and recalculation need a race too, so an empty profile takes the one just entered. */
  private saveRace({ distance, time }: RecentRace): void {
    const time_s = parseDuration(time);
    if (time_s === undefined || hasRace(this.plugin.settings)) return;
    void this.plugin.updateSettings({
      raceDistance: distance,
      raceTime: formatDuration(seconds(time_s)),
    });
  }
}
