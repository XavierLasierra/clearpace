import { DEFAULT_ROOT } from "@clearpace/core";
import {
  type App,
  debounce,
  normalizePath,
  PluginSettingTab,
  Setting,
  type SettingDefinitionItem,
} from "obsidian";
import type ClearPacePlugin from "@/main";
import { type ClearPaceSettings, DEFAULT_SETTINGS } from "./settings";

const SAVE_DELAY_MS = 800;

export class ClearPaceSettingTab extends PluginSettingTab {
  private readonly saveRoot: (value: string) => void;

  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin
  ) {
    super(app, plugin);
    this.saveRoot = debounce(
      (value: string) => void this.plugin.updateSettings({ root: normalizePath(value) }),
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
    ];
  }

  getControlValue(key: string): unknown {
    return this.plugin.settings[key as keyof ClearPaceSettings];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    if (key === "root" && typeof value === "string") {
      await this.plugin.updateSettings({ root: normalizePath(value) });
    } else if (key === "keepOriginal" && typeof value === "boolean") {
      await this.plugin.updateSettings({ keepOriginal: value });
    }
  }

  /** Obsidian before 1.13 renders the tab imperatively. */
  display(): void {
    const { containerEl } = this;
    const { t } = this.plugin;
    containerEl.empty();
    new Setting(containerEl)
      .setName(t("settings.root.name"))
      .setDesc(t("settings.root.desc"))
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_ROOT)
          .setValue(this.plugin.settings.root)
          .onChange(this.saveRoot)
      );
    new Setting(containerEl)
      .setName(t("settings.keep-original.name"))
      .setDesc(t("settings.keep-original.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.keepOriginal)
          .onChange((value) => void this.plugin.updateSettings({ keepOriginal: value }))
      );
  }
}
