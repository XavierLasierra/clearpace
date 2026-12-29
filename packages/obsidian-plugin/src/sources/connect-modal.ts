import { type ActivitySource, isFirstSyncStart, oldestFirstSync, SOURCES } from "@clearpace/core";
import { type App, Modal, Setting } from "obsidian";
import { localToday } from "@/local-date";
import type ClearPacePlugin from "@/main";
import { showDate } from "@/date-format";
import type { SourceService } from "./source-service";

const DAYS_PER_YEAR = 365;

/**
 * "Connect a service": how to get the key, the key, how long it lasts, then a check with the
 * service before anything is saved. Opens on a list when there is more than one.
 */
export class ConnectModal extends Modal {
  private key = "";
  private expiryDays: number | undefined;
  private syncOnStartup = false;
  /** First day to sync; undefined when the service has synced before and just carries on. */
  private syncFrom: string | undefined;
  private busy = false;

  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    private readonly sources: SourceService,
    private source: ActivitySource | undefined = SOURCES.length === 1 ? SOURCES[0] : undefined,
    /** Called when the form closes, connected or not; the settings tab redraws then. */
    private readonly onDone?: () => void
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.plugin.t("connect.title"));
    void this.render();
  }

  onClose(): void {
    this.contentEl.empty();
    this.onDone?.();
  }

  private async render(): Promise<void> {
    const { source } = this;
    if (source) this.syncFrom = await this.sources.suggestedStart(source.id);
    this.contentEl.empty();
    if (source) this.renderForm(source);
    else this.renderChoice();
  }

  private renderChoice(): void {
    const { t } = this.plugin;
    this.contentEl.createEl("p", { text: t("connect.choose") });
    for (const source of SOURCES) {
      new Setting(this.contentEl)
        .setName(t(source.name))
        .setDesc(t(source.blurb))
        .addButton((button) =>
          button.setButtonText(t("settings.sources.set-up")).onClick(() => {
            this.source = source;
            void this.render();
          })
        );
    }
  }

  private renderForm(source: ActivitySource): void {
    const { t } = this.plugin;
    const { contentEl } = this;
    const service = t(source.name);
    contentEl.createEl("h3", { text: service });
    contentEl.createEl("p", { text: t(source.blurb) });

    const steps = contentEl.createEl("ol", { cls: "clearpace-connect__steps" });
    for (const step of source.steps) {
      const item = steps.createEl("li", { text: t(step.text) });
      for (const link of step.links ?? []) {
        item.appendText(" ");
        item.createEl("a", { text: t(link.label), href: link.url });
      }
    }

    new Setting(contentEl).setName(t("connect.key")).addText((text) => {
      text.inputEl.type = "password";
      text.inputEl.autocomplete = "off";
      text.inputEl.setAttribute("aria-label", t("connect.key"));
      text.setPlaceholder(t("connect.key-placeholder")).onChange((value) => {
        this.key = value.trim();
      });
    });

    const choices = source.expiryChoicesDays ?? [];
    if (choices.length > 0) {
      this.expiryDays = choices.at(-1);
      new Setting(contentEl).setName(t("connect.expiry")).addDropdown((dropdown) => {
        dropdown.selectEl.setAttribute("aria-label", t("connect.expiry"));
        for (const days of choices) {
          dropdown.addOption(
            String(days),
            days === DAYS_PER_YEAR ? t("connect.expiry-year") : t("connect.expiry-days", { days })
          );
        }
        dropdown.setValue(String(this.expiryDays)).onChange((value) => {
          this.expiryDays = Number(value);
        });
      });
    }

    const today = localToday();
    const oldest = oldestFirstSync(today);
    if (this.syncFrom !== undefined) {
      new Setting(contentEl)
        .setName(t("connect.from"))
        .setDesc(t("connect.from-desc", { date: showDate(oldest, "dayMonthYear") }))
        .addText((text) => {
          text.inputEl.type = "date";
          text.inputEl.addClass("clearpace-date");
          text.inputEl.min = oldest;
          text.inputEl.max = today;
          text.inputEl.setAttribute("aria-label", t("connect.from"));
          text.setValue(this.syncFrom ?? "").onChange((value) => {
            this.syncFrom = value;
          });
        });
    }

    new Setting(contentEl)
      .setName(t("connect.startup"))
      .setDesc(t("connect.startup-desc"))
      .addToggle((toggle) =>
        toggle.setValue(this.syncOnStartup).onChange((value) => {
          this.syncOnStartup = value;
        })
      );

    contentEl.createEl("p", {
      text: t("connect.privacy", { service }),
      cls: "clearpace-panel__muted",
    });
    const status = contentEl.createEl("p", { cls: "clearpace-connect__status" });
    status.setAttribute("role", "status");

    new Setting(contentEl).addButton((button) =>
      button
        .setButtonText(t("connect.submit"))
        .setCta()
        .onClick(() => {
          if (this.busy) return;
          if (this.key === "") {
            status.setText(t("connect.key-missing"));
            return;
          }
          if (this.syncFrom !== undefined && !isFirstSyncStart(this.syncFrom, localToday())) {
            status.setText(t("connect.from-invalid", { date: showDate(oldest, "dayMonthYear") }));
            return;
          }
          this.busy = true;
          button.setDisabled(true);
          status.setText(t("connect.checking"));
          this.sources
            .connect(source.id, this.key, this.expiryDays, this.syncOnStartup, this.syncFrom)
            .then(() => this.close())
            .catch((error: unknown) => {
              status.setText(this.sources.explain(source, error));
              button.setDisabled(false);
            })
            .finally(() => {
              this.busy = false;
            });
        })
    );
  }
}
