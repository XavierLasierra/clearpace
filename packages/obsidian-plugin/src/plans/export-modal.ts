import type { MessageKey, WorkoutExport } from "@clearpace/core";
import { type App, Modal } from "obsidian";
import type ClearPacePlugin from "@/main";

const STEPS = [
  "export.step.connect",
  "export.step.copy",
  "export.step.eject",
  "export.step.find",
] as const satisfies readonly MessageKey[];

/** What was exported and how to get it onto the watch, shown until the user closes it. */
export class ExportModal extends Modal {
  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    private readonly folder: string,
    private readonly result: WorkoutExport
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl, folder } = this;
    const { t } = this.plugin;
    const { workouts: count, skipped } = this.result;
    this.setTitle(t("export.title"));
    contentEl.createEl("p", { text: t("export.done", { count, folder }) });
    if (skipped.length > 0) {
      contentEl.createEl("p", { text: t("export.skipped", { titles: skipped.join(", ") }) });
    }
    contentEl.createEl("p", { text: t("export.garmin-only") });
    const steps = contentEl.createEl("ol", { cls: "clearpace-connect__steps" });
    for (const step of STEPS) steps.createEl("li", { text: t(step, { folder }) });
    for (const note of ["export.update", "export.no-drive"] as const) {
      contentEl.createEl("p", { text: t(note), cls: "clearpace-panel__muted" });
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
