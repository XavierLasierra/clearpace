import {
  formatPace,
  isIsoDate,
  paceRange,
  type SessionChanges,
  type SessionNote,
  secondsPerKm,
} from "@clearpace/core";
import { type App, Modal, Setting } from "obsidian";
import type ClearPacePlugin from "@/main";

const KM = 1000;
const DECIMAL = /^\d+([.,]\d+)?$/;
const PACE_TEXT = /^\s*\d{1,2}:[0-5]\d(\s*[-–]\s*\d{1,2}:[0-5]\d)?\s*$/;

export interface SessionEditResult {
  readonly changes: SessionChanges;
  /** Path of a session to swap dates with, instead of a new date. */
  readonly swapWith?: string;
}

/** Edits one session by hand: date, distance, pace, skip, or swap with another (TSK-027). */
export class SessionEditModal extends Modal {
  private date: string;
  private distance: string;
  private pace: string;
  private skipped: boolean;
  private swapWith = "";

  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    private readonly session: SessionNote,
    /** Other sessions of the plan that can swap with this one: [path, label]. */
    private readonly swapOptions: ReadonlyArray<readonly [string, string]>,
    private readonly onSubmit: (result: SessionEditResult) => Promise<string | undefined>
  ) {
    super(app);
    this.date = session.date;
    this.distance =
      session.target_distance_m === undefined ? "" : String(session.target_distance_m / KM);
    this.pace = formatPaceRange(session);
    this.skipped = session.status === "skipped";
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
    new Setting(contentEl)
      .setName(t("session-edit.distance"))
      .setDesc(t("session-edit.distance-desc"))
      .addText((text) => {
        text.inputEl.inputMode = "decimal";
        text.inputEl.setAttribute("aria-label", t("session-edit.distance"));
        text.setValue(this.distance).onChange((value) => (this.distance = value.trim()));
      });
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
    if (this.distance !== "" && !DECIMAL.test(this.distance))
      return t("session-edit.error.distance");
    if (this.pace.trim() !== "" && !PACE_TEXT.test(this.pace)) return t("session-edit.error.pace");
    const range = this.pace.trim() === "" ? undefined : paceRange(this.pace);
    const s = this.session;
    const changes: { -readonly [K in keyof SessionChanges]: SessionChanges[K] } = {};
    if (this.swapWith === "" && this.date !== s.date) changes.date = this.date;
    const distance =
      this.distance === "" ? undefined : Math.round(Number(this.distance.replace(",", ".")) * KM);
    if (distance !== undefined && distance !== s.target_distance_m)
      changes.target_distance_m = distance;
    if (this.pace !== formatPaceRange(s)) {
      changes.pace_s_per_km = range ? ([range.min, range.max] as const) : null;
    }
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

function formatPaceRange(session: SessionNote): string {
  const { target_pace_min_s_per_km: min, target_pace_max_s_per_km: max } = session;
  if (min === undefined || max === undefined) return "";
  const pace = (s: number) => formatPace(secondsPerKm(s)).replace(" /km", "");
  return min === max ? pace(min) : `${pace(min)}-${pace(max)}`;
}
