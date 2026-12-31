import {
  EXPORT_RANGES,
  type ExportRange,
  type MessageKey,
  type WorkoutExport,
} from "@clearpace/core";
import { type App, Modal, Setting } from "obsidian";
import { showDate } from "@/date-format";
import type ClearPacePlugin from "@/main";

const RANGE_LABEL: Record<ExportRange, MessageKey> = {
  "two-weeks": "export.range.two-weeks",
  "four-weeks": "export.range.four-weeks",
  plan: "export.range.plan",
};

/**
 * Runners report that some Garmin watches keep 25 saved workouts. Garmin gives no figure for
 * workouts on the calendar, so above this the runner is asked to check.
 */
const MANY_WORKOUTS = 25;

const STEPS = [
  "export.step.connect",
  "export.step.copy",
  "export.step.eject",
  "export.step.find",
] as const satisfies readonly MessageKey[];

/** Asks how far ahead to export, then says how to get the files onto the watch. */
export class ExportModal extends Modal {
  private range: ExportRange;

  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    /** What an export of this range would hold. */
    private readonly preview: (range: ExportRange) => WorkoutExport
  ) {
    super(app);
    this.range = plugin.settings.exportRange;
  }

  onOpen(): void {
    const { contentEl } = this;
    const { t, exporter } = this.plugin;
    this.setTitle(t("export.title"));
    let update = (): void => undefined;

    new Setting(contentEl).setName(t("export.range")).addDropdown((dropdown) => {
      dropdown.selectEl.setAttribute("aria-label", t("export.range"));
      for (const range of EXPORT_RANGES) dropdown.addOption(range, t(RANGE_LABEL[range]));
      dropdown.setValue(this.range).onChange((value) => {
        this.range = EXPORT_RANGES.find((range) => range === value) ?? this.range;
        update();
      });
    });
    const summary = contentEl.createEl("p");
    summary.setAttribute("role", "status");

    new Setting(contentEl).addButton((button) => {
      button
        .setButtonText(t("export.submit"))
        .setCta()
        .onClick(async () => {
          button.setDisabled(true);
          const result = await exporter.write(this.range);
          if (result && result.workouts > 0) this.renderDone(result);
          else update();
        });
      update = () => {
        const { workouts: count, lastDate } = this.preview(this.range);
        summary.setText(
          lastDate === undefined
            ? t("export.count.none")
            : t("export.count", { count, date: showDate(lastDate, "weekdayDayMonth") })
        );
        button.setDisabled(count === 0);
      };
    });
    update();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private renderDone({ workouts: count, lastDate, skipped }: WorkoutExport): void {
    const { contentEl } = this;
    const { t, exporter } = this.plugin;
    const { folder } = exporter;
    const date = lastDate === undefined ? "" : showDate(lastDate, "weekdayDayMonth");
    contentEl.empty();
    contentEl.createEl("p", { text: t("export.done", { count, date, folder }) });
    if (skipped.length > 0) {
      contentEl.createEl("p", { text: t("export.skipped", { titles: skipped.join(", ") }) });
    }
    contentEl.createEl("p", { text: t("export.garmin-only") });
    const steps = contentEl.createEl("ol", { cls: "clearpace-connect__steps" });
    for (const step of STEPS) steps.createEl("li", { text: t(step, { folder }) });
    if (count > MANY_WORKOUTS) contentEl.createEl("p", { text: t("export.many", { date }) });
    for (const note of ["export.update", "export.no-drive"] as const) {
      contentEl.createEl("p", { text: t(note), cls: "clearpace-panel__muted" });
    }
    // The button that had the focus is gone; without this, a screen reader loses its place.
    contentEl.tabIndex = -1;
    contentEl.focus();
  }
}
