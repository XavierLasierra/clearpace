import {
  formatPaceRange,
  isIsoDate,
  isPaceRangeText,
  METRES_PER_KM,
  parseKm,
  parsePaceRange,
  type SessionChanges,
  type SessionNote,
  type SessionSlot,
  sessionPaceRange,
  workoutView,
} from "@clearpace/core";
import { type App, Modal, Setting } from "obsidian";
import type ClearPacePlugin from "@/main";

export interface SessionEditResult {
  readonly changes: SessionChanges;
  /** Path of a session to swap dates with, instead of a new date. */
  readonly swapWith?: string;
}

/** Edits one session by hand: date, distance, pace, skip, or swap with another. */
export class SessionEditModal extends Modal {
  private date: string;
  private distance: string;
  private pace: string;
  private skipped: boolean;
  private slot: SessionSlot | "";
  private swapWith = "";

  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    private readonly session: SessionNote,
    /** Other sessions of the plan that can swap with this one: [path, label]. */
    private readonly swapOptions: ReadonlyArray<readonly [string, string]>,
    private readonly onSubmit: (result: SessionEditResult) => Promise<string | undefined>,
    /** Opens the workout builder for this session. */
    private readonly onEditWorkout: () => void
  ) {
    super(app);
    this.date = session.date;
    this.distance =
      session.target_distance_m === undefined
        ? ""
        : String(session.target_distance_m / METRES_PER_KM);
    this.pace = paceText(session);
    this.skipped = session.status === "skipped";
    this.slot = session.slot ?? "";
  }

  onOpen(): void {
    const { t } = this.plugin;
    const { contentEl } = this;
    this.setTitle(t("session-edit.title"));
    contentEl.createEl("p", { text: this.session.title, cls: "clearpace-panel__summary" });

    // The goal race stays on the plan's race date: no moving, swapping or skipping it.
    const isRace = this.session.type === "race";
    if (!isRace) {
      new Setting(contentEl).setName(t("session-edit.date")).addText((text) => {
        text.inputEl.type = "date";
        text.inputEl.addClass("clearpace-date");
        text.inputEl.setAttribute("aria-label", t("session-edit.date"));
        text.setValue(this.date).onChange((value) => (this.date = value));
      });
      if (this.swapOptions.length > 0) {
        new Setting(contentEl).setName(t("session-edit.swap")).addDropdown((dropdown) => {
          dropdown.selectEl.setAttribute("aria-label", t("session-edit.swap"));
          dropdown.addOption("", t("session-edit.swap-none"));
          for (const [path, label] of this.swapOptions) dropdown.addOption(path, label);
          dropdown.onChange((value) => (this.swapWith = value));
        });
      }
    }
    // Strength is measured in time: distance and pace do not apply.
    if (this.session.type !== "strength") {
      const { steps } = this.session;
      new Setting(contentEl)
        .setName(t("session.workout"))
        .setDesc(
          steps
            ? workoutView(steps, sessionPaceRange(this.session), t).total
            : t("session-card.no-workout")
        )
        .addButton((button) =>
          button
            .setButtonText(t(steps ? "session-card.edit-workout" : "session-card.add-workout"))
            .onClick(() => {
              this.close();
              this.onEditWorkout();
            })
        );
    }
    // With steps, the steps set the distance: one place to change it.
    if (this.session.type !== "strength" && !this.session.steps) {
      new Setting(contentEl)
        .setName(t("session-edit.distance"))
        .setDesc(t("session-edit.distance-desc"))
        .addText((text) => {
          text.inputEl.inputMode = "decimal";
          text.inputEl.setAttribute("aria-label", t("session-edit.distance"));
          text.setValue(this.distance).onChange((value) => (this.distance = value.trim()));
        });
    }
    if (this.session.type !== "strength") {
      new Setting(contentEl)
        .setName(t("session-edit.pace"))
        .setDesc(t("session-edit.pace-desc"))
        .addText((text) => {
          text.inputEl.setAttribute("aria-label", t("session-edit.pace"));
          text
            .setPlaceholder("4:30-4:40")
            .setValue(this.pace)
            .onChange((v) => (this.pace = v));
        });
    }
    new Setting(contentEl).setName(t("session-edit.slot")).addDropdown((dropdown) => {
      dropdown.selectEl.setAttribute("aria-label", t("session-edit.slot"));
      dropdown
        .addOption("", t("slot.any"))
        .addOption("morning", t("slot.morning"))
        .addOption("afternoon", t("slot.afternoon"))
        .setValue(this.slot)
        .onChange((value) => (this.slot = value as SessionSlot | ""));
    });
    if (!isRace) {
      new Setting(contentEl).setName(t("session-edit.skip")).addToggle((toggle) => {
        toggle.toggleEl.setAttribute("aria-label", t("session-edit.skip"));
        toggle.setValue(this.skipped).onChange((value) => (this.skipped = value));
      });
    }

    const error = contentEl.createEl("p", {
      cls: "clearpace-modal__error",
      attr: { role: "alert" },
    });
    new Setting(contentEl).addButton((button) =>
      button
        .setButtonText(t("session-edit.save"))
        .setCta()
        .onClick(async () => {
          const result = this.read();
          if (typeof result === "string") return error.setText(result);
          button.setDisabled(true);
          const failure = await this.onSubmit(result);
          if (failure === undefined) this.close();
          else {
            error.setText(failure);
            button.setDisabled(false);
          }
        })
    );
  }

  /** The changes the form describes, or a message saying what is wrong. */
  private read(): SessionEditResult | string {
    const { t } = this.plugin;
    if (this.swapWith === "" && !isIsoDate(this.date)) return t("session-edit.error.date");
    if (this.swapWith !== "" && this.date !== this.session.date) {
      return t("session-edit.error.swap-and-date");
    }
    if (this.distance !== "" && parseKm(this.distance) === undefined)
      return t("session-edit.error.distance");
    if (this.pace.trim() !== "" && !isPaceRangeText(this.pace)) return t("session-edit.error.pace");
    const range = this.pace.trim() === "" ? undefined : parsePaceRange(this.pace);
    const s = this.session;
    const changes: { -readonly [K in keyof SessionChanges]: SessionChanges[K] } = {};
    if (this.swapWith === "" && this.date !== s.date) changes.date = this.date;
    const distance = this.distance === "" ? undefined : parseKm(this.distance);
    if (distance !== undefined && distance !== s.target_distance_m)
      changes.target_distance_m = distance;
    if (this.pace !== paceText(s)) {
      changes.pace_s_per_km = range ?? null;
    }
    if (this.slot !== (s.slot ?? "")) changes.slot = this.slot === "" ? null : this.slot;
    if ((s.status === "skipped") !== this.skipped)
      changes.status = this.skipped ? "skipped" : "planned";
    return {
      changes,
      ...(this.swapWith === "" ? {} : { swapWith: this.swapWith }),
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/** The form's pace text: "4:10–4:20" without the unit, or empty without a target. */
function paceText(session: SessionNote): string {
  const range = sessionPaceRange(session);
  return range ? formatPaceRange(range, { unit: false }) : "";
}
