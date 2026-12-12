import {
  type GeneratedPlan,
  joinPath,
  PlanExistsError,
  writeGeneratedPlan,
  writeMethodNotes,
} from "@clearpace/core";
import { Notice } from "obsidian";
import { VaultStore } from "@/adapters/vault-store";
import { dailyNoteLinker } from "@/daily-notes";
import { localToday } from "@/local-date";
import { INTENSITY_IDS, INTENSITY_LABEL } from "@/settings/settings";
import type ClearPacePlugin from "@/main";
import { NewPlanModal } from "./new-plan-modal";

const NOTICE_MS = 8000;

/** "New plan": collects the generator's inputs and writes the plan notes (TSK-007, TSK-010). */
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
        intensities: INTENSITY_IDS.map((id) => ({ id, label: plugin.t(INTENSITY_LABEL[id]) })),
        recentDistance: settings.raceDistance,
        recentTime: settings.raceTime,
      },
      (plan) => this.create(plan)
    ).open();
  }

  /** Writes the plan; returns a message to show in the form when it cannot. */
  private async create(plan: GeneratedPlan): Promise<string | undefined> {
    const { plugin } = this;
    const { t } = plugin;
    let result: { planPath: string; created: number };
    try {
      const store = new VaultStore(plugin.app);
      const layout = { root: joinPath(plugin.settings.root) };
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
        reason: error instanceof Error ? error.message : String(error),
      });
    }
    // The plan exists now: whatever happens next, the form closes. The method notes the
    // sessions link to are copied after it; ones already there (perhaps edited) are kept.
    await writeMethodNotes(new VaultStore(plugin.app), { root: joinPath(plugin.settings.root) });
    new Notice(t("plan-new.done", { sessions: result.created }), NOTICE_MS);
    plugin.matcher.schedule();
    void plugin.app.workspace.openLinkText(result.planPath, "", false).catch(() => undefined);
    return undefined;
  }
}
