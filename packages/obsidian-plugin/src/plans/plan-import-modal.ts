import { type PlanDetails, parseDuration, RACE_DISTANCES } from "@clearpace/core";
import { type App, Modal, Setting } from "obsidian";
import type ClearPacePlugin from "@/main";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type PlanImportDetails = Omit<PlanDetails, "source">;

/** Asks for the plan details a hand-written table does not hold. */
export class PlanImportModal extends Modal {
  private name: string;
  private raceDistance: PlanDetails["raceDistance"] = "half";
  private raceDate = "";
  private goalTime = "";

  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    defaultName: string,
    private readonly onSubmit: (details: PlanImportDetails) => void
  ) {
    super(app);
    this.name = defaultName;
  }

  onOpen(): void {
    const { t } = this.plugin;
    const { contentEl } = this;
    this.setTitle(t("plan-import.title"));

    new Setting(contentEl)
      .setName(t("plan-import.name"))
      .addText((text) => text.setValue(this.name).onChange((value) => (this.name = value.trim())));
    new Setting(contentEl).setName(t("plan-import.distance")).addDropdown((dropdown) => {
      for (const distance of RACE_DISTANCES)
        dropdown.addOption(distance, t(`distance.${distance}`));
      dropdown.setValue(this.raceDistance).onChange((value) => {
        this.raceDistance = value as PlanDetails["raceDistance"];
      });
    });
    new Setting(contentEl)
      .setName(t("plan-import.race-date"))
      .addText((text) =>
        text.setPlaceholder("YYYY-MM-DD").onChange((value) => (this.raceDate = value.trim()))
      );
    new Setting(contentEl)
      .setName(t("plan-import.goal"))
      .setDesc(t("plan-import.goal-desc"))
      .addText((text) =>
        text.setPlaceholder("1:27:00").onChange((value) => (this.goalTime = value.trim()))
      );

    const error = contentEl.createEl("p", { cls: "clearpace-modal__error" });
    new Setting(contentEl).addButton((button) =>
      button
        .setButtonText(t("plan-import.submit"))
        .setCta()
        .onClick(() => {
          const goal = this.goalTime === "" ? undefined : parseDuration(this.goalTime);
          if (this.name === "") return error.setText(t("plan-import.error.name"));
          if (!ISO_DATE.test(this.raceDate)) return error.setText(t("plan-import.error.date"));
          if (this.goalTime !== "" && goal === undefined)
            return error.setText(t("plan-import.error.goal"));
          this.close();
          this.onSubmit({
            name: this.name,
            raceDistance: this.raceDistance,
            raceDate: this.raceDate,
            ...(goal === undefined ? {} : { goalTime_s: goal }),
          });
        })
    );
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
