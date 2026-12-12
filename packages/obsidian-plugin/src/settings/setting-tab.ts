import { DEFAULT_ROOT } from "@clearpace/core";
import {
  type App,
  debounce,
  normalizePath,
  PluginSettingTab,
  SecretComponent,
  Setting,
  type SettingDefinitionItem,
} from "obsidian";
import type ClearPacePlugin from "@/main";
import { type ClearPaceSettings, DEFAULT_SETTINGS } from "./settings";

const SAVE_DELAY_MS = 800;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class ClearPaceSettingTab extends PluginSettingTab {
  private readonly saveRoot: (value: string) => void;
  private readonly saveExpiry: (value: string) => void;

  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin
  ) {
    super(app, plugin);
    this.saveRoot = debounce((value: string) => void this.save("root", value), SAVE_DELAY_MS, true);
    this.saveExpiry = debounce(
      (value: string) => void this.save("garminKeyExpires", value),
      SAVE_DELAY_MS,
      true
    );
  }

  /** Obsidian 1.13+: declarative settings, which also appear in settings search. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    const { t } = this.plugin;
    return [
      {
        name: t("settings.root.name"),
        desc: t("settings.root.desc"),
        control: { type: "folder", key: "root", defaultValue: DEFAULT_ROOT },
      },
      {
        name: t("settings.keep-original.name"),
        desc: t("settings.keep-original.desc"),
        control: {
          type: "toggle",
          key: "keepOriginal",
          defaultValue: DEFAULT_SETTINGS.keepOriginal,
        },
      },
      {
        type: "group",
        heading: t("settings.garmin.heading"),
        items: [
          {
            name: t("settings.garmin.key.name"),
            desc: t("settings.garmin.key.desc"),
            control: { type: "secret", key: "garminKeySecret" },
          },
          {
            name: t("settings.garmin.expires.name"),
            desc: t("settings.garmin.expires.desc"),
            control: {
              type: "text",
              key: "garminKeyExpires",
              placeholder: "YYYY-MM-DD",
              validate: (value: string) =>
                value === "" || ISO_DATE.test(value)
                  ? undefined
                  : t("settings.garmin.expires.invalid"),
            },
          },
          {
            name: t("settings.garmin.startup.name"),
            control: {
              type: "toggle",
              key: "garminSyncOnStartup",
              defaultValue: DEFAULT_SETTINGS.garminSyncOnStartup,
            },
          },
        ],
      },
    ];
  }

  getControlValue(key: string): unknown {
    return this.plugin.settings[key as keyof ClearPaceSettings];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    await this.save(key, value);
  }

  /** Obsidian before 1.13 renders the tab imperatively. */
  display(): void {
    const { containerEl } = this;
    const { t, settings } = this.plugin;
    containerEl.empty();

    new Setting(containerEl)
      .setName(t("settings.root.name"))
      .setDesc(t("settings.root.desc"))
      .addText((text) =>
        text.setPlaceholder(DEFAULT_ROOT).setValue(settings.root).onChange(this.saveRoot)
      );
    new Setting(containerEl)
      .setName(t("settings.keep-original.name"))
      .setDesc(t("settings.keep-original.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(settings.keepOriginal)
          .onChange((value) => void this.save("keepOriginal", value))
      );

    new Setting(containerEl).setName(t("settings.garmin.heading")).setHeading();
    new Setting(containerEl)
      .setName(t("settings.garmin.key.name"))
      .setDesc(t("settings.garmin.key.desc"))
      .addComponent((el) =>
        new SecretComponent(this.app, el)
          .setValue(settings.garminKeySecret)
          .onChange((value) => void this.save("garminKeySecret", value ?? ""))
      );
    new Setting(containerEl)
      .setName(t("settings.garmin.expires.name"))
      .setDesc(t("settings.garmin.expires.desc"))
      .addText((text) =>
        text
          .setPlaceholder("YYYY-MM-DD")
          .setValue(settings.garminKeyExpires)
          .onChange(this.saveExpiry)
      );
    new Setting(containerEl)
      .setName(t("settings.garmin.startup.name"))
      .addToggle((toggle) =>
        toggle
          .setValue(settings.garminSyncOnStartup)
          .onChange((value) => void this.save("garminSyncOnStartup", value))
      );
  }

  /** Every write goes through readSettings, which drops values of the wrong type or shape. */
  private async save(key: string, value: unknown): Promise<void> {
    const normalised = key === "root" && typeof value === "string" ? normalizePath(value) : value;
    await this.plugin.updateSettings({ [key]: normalised });
  }
}
