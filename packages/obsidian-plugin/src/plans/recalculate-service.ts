import {
  applyRecalculation,
  checkFingerprints,
  errorMessage,
  formatKm,
  metres,
  planPaths,
  planRecalculation,
  writeMethodNotes,
} from "@clearpace/core";
import { type App, Modal, Setting } from "obsidian";
import { dailyNoteLinker } from "@/daily-notes";
import { localToday } from "@/local-date";
import { profileFrom } from "@/settings/settings";
import type ClearPacePlugin from "@/main";
import { showDate } from "@/date-format";

/** "Recalculate remaining weeks" from an alert. */
export class RecalculateService {
  constructor(private readonly plugin: ClearPacePlugin) {}

  async open(planId: string): Promise<void> {
    const { plugin } = this;
    const { t } = plugin;
    const vdot = profileFrom(plugin.settings).vdot;
    if (vdot === undefined) {
      plugin.notify(t("recalc.no-fitness"), "long");
      return;
    }
    const index = await plugin.readyIndex();
    const plan = index.plans().find(([, p]) => p.id === planId)?.[1];
    if (!plan) return;
    const result = planRecalculation({
      plan,
      sessions: index.sessions(planId),
      activities: index.activities(),
      today: localToday(),
      vdot,
    });
    if (!result.ok) {
      plugin.notify(result.issues.map((i) => t(i.key, i.vars)).join("\n"), "long");
      return;
    }
    const store = plugin.store;
    const recalc = result.value;
    const checked = await checkFingerprints(store, recalc);
    const lines = [
      t("recalc.summary", {
        start: showDate(recalc.generated.startDate, "dayMonth"),
        weeks: recalc.generated.weeks.length,
        volume: formatKm(metres(recalc.generated.input.weeklyVolume_m)),
      }),
      t("recalc.replace", { count: checked.replace.length }),
      ...(checked.kept.length > 0 ? [t("recalc.keep", { count: checked.kept.length })] : []),
    ];
    new ConfirmModal(plugin.app, plugin, lines, async () => {
      try {
        const done = await applyRecalculation(
          store,
          plugin.layout,
          recalc,
          checked,
          planPaths(index.plans()).get(planId),
          t,
          dailyNoteLinker(plugin.app)
        );
        // The new sessions link to these notes, missing if Obsidian's language has changed.
        await writeMethodNotes(store, plugin.layout, t);
        plugin.notify(t("recalc.done", done), "long");
      } catch (error) {
        plugin.notify(t("recalc.failed", { reason: errorMessage(error) }), "long");
      }
      plugin.matcher.schedule();
    }).open();
  }
}

class ConfirmModal extends Modal {
  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    private readonly lines: readonly string[],
    private readonly onConfirm: () => Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { t } = this.plugin;
    this.setTitle(t("recalc.title"));
    for (const line of this.lines) this.contentEl.createEl("p", { text: line });
    new Setting(this.contentEl)
      .addButton((button) => button.setButtonText(t("recalc.cancel")).onClick(() => this.close()))
      .addButton((button) =>
        button
          .setButtonText(t("recalc.confirm"))
          .setCta()
          .onClick(() => {
            button.setDisabled(true);
            void this.onConfirm().finally(() => this.close());
          })
      );
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
