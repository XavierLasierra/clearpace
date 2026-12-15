import {
  applyRecalculation,
  checkFingerprints,
  formatKm,
  joinPath,
  metres,
  planRecalculation,
} from "@clearpace/core";
import { type App, Modal, moment, Notice, Setting } from "obsidian";
import { VaultStore } from "@/adapters/vault-store";
import { dailyNoteLinker } from "@/daily-notes";
import { localToday } from "@/local-date";
import { profileFrom } from "@/settings/settings";
import type ClearPacePlugin from "@/main";

const NOTICE_MS = 8000;

/** "Recalculate remaining weeks" from an alert (TSK-009, D-017). */
export class RecalculateService {
  constructor(private readonly plugin: ClearPacePlugin) {}

  async open(planId: string): Promise<void> {
    const { plugin } = this;
    const { t } = plugin;
    const vdot = profileFrom(plugin.settings).vdot;
    if (vdot === undefined) {
      new Notice(t("recalc.no-fitness"), NOTICE_MS);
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
      new Notice(result.issues.map((i) => t(i.key, i.vars)).join("\n"), NOTICE_MS);
      return;
    }
    const store = new VaultStore(plugin.app);
    const recalc = result.value;
    const checked = await checkFingerprints(store, recalc);
    const lines = [
      t("recalc.summary", {
        start: moment(recalc.generated.startDate).format("D MMM"),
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
          { root: joinPath(plugin.settings.root) },
          recalc,
          checked,
          t,
          dailyNoteLinker(plugin.app)
        );
        new Notice(t("recalc.done", done), NOTICE_MS);
      } catch (error) {
        new Notice(
          t("recalc.failed", { reason: error instanceof Error ? error.message : String(error) }),
          NOTICE_MS
        );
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
