import {
  type ActivitySource,
  DEFAULT_ROOT,
  isIsoDate,
  type MessageKey,
  RACE_DISTANCES,
  ROUTE_SHAPES,
  SOURCES,
} from "@clearpace/core";
import {
  type App,
  type Debouncer,
  debounce,
  normalizePath,
  PluginSettingTab,
  requireApiVersion,
  Setting,
  type SettingDefinition,
  type SettingDefinitionItem,
} from "obsidian";
import type ClearPacePlugin from "@/main";
import {
  type ClearPaceSettings,
  DEFAULT_SETTINGS,
  HR_MAX_BPM,
  HR_MIN_BPM,
  importFolder,
  isHeartRate,
  INTENSITY_IDS,
  INTENSITY_LABEL,
  isRaceTime,
  ROUTE_SHAPE_LABEL,
} from "./settings";
import { showDate } from "@/date-format";

const SAVE_DELAY_MS = 800;
/** Control keys of the per-service "sync on start" toggles: "source-startup:garmin". */
const STARTUP_PREFIX = "source-startup:";

const startupSourceId = (key: string): string | undefined =>
  key.startsWith(STARTUP_PREFIX) ? key.slice(STARTUP_PREFIX.length) : undefined;

type Key = keyof ClearPaceSettings;

/** A free-text field: what it saves, and the message shown while its input is invalid. */
interface TextField {
  readonly key: Key;
  readonly name: MessageKey;
  readonly desc?: MessageKey;
  readonly placeholder: MessageKey;
  readonly invalid: MessageKey;
  readonly valid: (text: string) => boolean;
}

const TEXT_FIELDS = {
  raceTime: {
    key: "raceTime",
    name: "settings.profile.race.time.name",
    desc: "settings.profile.race.time.desc",
    placeholder: "settings.profile.race.time.placeholder",
    invalid: "settings.profile.race.time.invalid",
    valid: isRaceTime,
  },
  raceDate: {
    key: "raceDate",
    name: "settings.profile.race.date.name",
    placeholder: "settings.date.placeholder",
    invalid: "settings.date.invalid",
    valid: isIsoDate,
  },
} as const satisfies Record<string, TextField>;

const HEART_RATES = [
  {
    key: "hrRestBpm",
    name: "settings.profile.hr-rest.name",
    desc: "settings.profile.hr-rest.desc",
  },
  {
    key: "hrThresholdBpm",
    name: "settings.profile.hr-threshold.name",
    desc: "settings.profile.hr-threshold.desc",
  },
  { key: "hrMaxBpm", name: "settings.profile.hr-max.name", desc: "settings.profile.hr-max.desc" },
] as const satisfies ReadonlyArray<{ key: Key; name: MessageKey; desc: MessageKey }>;

export class ClearPaceSettingTab extends PluginSettingTab {
  /** One debouncer per key, so typing in one field never drops a pending edit of another. */
  private readonly pending = new Map<string, Debouncer<[unknown], void>>();

  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin
  ) {
    super(app, plugin);
  }

  /** Obsidian 1.13+: declarative settings, which also appear in settings search. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    const { t } = this.plugin;
    const text = (field: TextField): SettingDefinition => ({
      name: t(field.name),
      ...(field.desc ? { desc: t(field.desc) } : {}),
      control: {
        type: "text",
        key: field.key,
        placeholder: t(field.placeholder),
        validate: (value: string) =>
          value === "" || field.valid(value) ? undefined : t(field.invalid),
      },
    });
    return [
      {
        name: t("settings.import.name"),
        desc: t("settings.import.desc", { folder: importFolder(this.plugin.settings) }),
        action: () => this.plugin.importer.pickFiles(),
      },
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
        name: t("settings.intensity.name"),
        desc: t("settings.intensity.desc"),
        control: {
          type: "dropdown",
          key: "defaultIntensity",
          options: this.intensityOptions(),
          defaultValue: DEFAULT_SETTINGS.defaultIntensity,
        },
      },
      {
        name: t("settings.route.name"),
        desc: t("settings.route.desc"),
        control: {
          type: "dropdown",
          key: "routeShape",
          options: this.routeOptions(),
          defaultValue: DEFAULT_SETTINGS.routeShape,
        },
      },
      {
        type: "group",
        heading: t("settings.sources.heading"),
        items: SOURCES.flatMap((source) => this.sourceDefinitions(source)),
      },
      {
        type: "group",
        heading: t("settings.profile.heading"),
        items: [
          {
            name: t("settings.profile.fill.name"),
            desc: t("settings.profile.fill.desc"),
            action: () => void this.fillProfile(),
          },
          ...HEART_RATES.map(({ key, name, desc }) => ({
            name: t(name),
            desc: t(desc),
            control: {
              type: "number" as const,
              key,
              min: 0,
              max: HR_MAX_BPM,
              step: 1,
              validate: (value: number) =>
                isHeartRate(value) ? undefined : t("settings.profile.hr.invalid"),
            },
          })),
          {
            name: t("settings.profile.race.distance.name"),
            desc: t("settings.profile.race.distance.desc"),
            control: { type: "dropdown", key: "raceDistance", options: this.distanceOptions() },
          },
          text(TEXT_FIELDS.raceTime),
          text(TEXT_FIELDS.raceDate),
        ],
      },
    ];
  }

  getControlValue(key: string): unknown {
    const startup = startupSourceId(key);
    if (startup !== undefined) return this.plugin.settings.sources[startup]?.syncOnStartup ?? false;
    return this.plugin.settings[key as Key];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const startup = startupSourceId(key);
    if (startup !== undefined) await this.saveStartup(startup, value === true);
    else await this.save(key, value);
  }

  /** Obsidian before 1.13 renders the tab imperatively. */
  display(): void {
    const { containerEl } = this;
    const { t, settings } = this.plugin;
    containerEl.empty();

    new Setting(containerEl)
      .setName(t("settings.import.name"))
      .setDesc(t("settings.import.desc", { folder: importFolder(settings) }))
      .addButton((button) =>
        button
          .setButtonText(t("settings.import.button"))
          .setCta()
          .onClick(() => this.plugin.importer.pickFiles())
      );
    new Setting(containerEl)
      .setName(t("settings.root.name"))
      .setDesc(t("settings.root.desc"))
      .addText((text) => {
        text.inputEl.setAttribute("aria-label", t("settings.root.name"));
        text
          .setPlaceholder(DEFAULT_ROOT)
          .setValue(settings.root)
          .onChange((value) => this.saveLater("root", value));
      });
    new Setting(containerEl)
      .setName(t("settings.keep-original.name"))
      .setDesc(t("settings.keep-original.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(settings.keepOriginal)
          .onChange((value) => void this.save("keepOriginal", value))
      );
    new Setting(containerEl)
      .setName(t("settings.intensity.name"))
      .setDesc(t("settings.intensity.desc"))
      .addDropdown((dropdown) => {
        dropdown.selectEl.setAttribute("aria-label", t("settings.intensity.name"));
        dropdown
          .addOptions(this.intensityOptions())
          .setValue(settings.defaultIntensity)
          .onChange((value) => void this.save("defaultIntensity", value));
      });
    new Setting(containerEl)
      .setName(t("settings.route.name"))
      .setDesc(t("settings.route.desc"))
      .addDropdown((dropdown) => {
        dropdown.selectEl.setAttribute("aria-label", t("settings.route.name"));
        dropdown
          .addOptions(this.routeOptions())
          .setValue(settings.routeShape)
          .onChange((value) => void this.save("routeShape", value));
      });

    new Setting(containerEl).setName(t("settings.sources.heading")).setHeading();
    for (const source of SOURCES) this.addSource(source);

    new Setting(containerEl).setName(t("settings.profile.heading")).setHeading();
    new Setting(containerEl)
      .setName(t("settings.profile.fill.name"))
      .setDesc(t("settings.profile.fill.desc"))
      .addButton((button) =>
        button
          .setButtonText(t("settings.profile.fill.button"))
          .onClick(() => void this.fillProfile())
      );
    for (const { key, name, desc } of HEART_RATES) {
      const setting = new Setting(containerEl).setName(t(name)).setDesc(t(desc));
      setting.addText((text) => {
        const input = text.inputEl;
        input.type = "number";
        input.inputMode = "numeric";
        input.min = String(HR_MIN_BPM);
        input.max = String(HR_MAX_BPM);
        input.setAttribute("aria-label", t(name));
        const stored = settings[key];
        text.setValue(stored > 0 ? String(stored) : "").onChange((value) => {
          const bpm = value.trim() === "" ? 0 : Number(value);
          const ok = isHeartRate(bpm);
          this.showValidity(setting, input, ok ? t(desc) : t("settings.profile.hr.invalid"), ok);
          if (ok) this.saveLater(key, bpm);
        });
      });
    }
    new Setting(containerEl)
      .setName(t("settings.profile.race.distance.name"))
      .setDesc(t("settings.profile.race.distance.desc"))
      .addDropdown((dropdown) => {
        dropdown.selectEl.setAttribute("aria-label", t("settings.profile.race.distance.name"));
        dropdown
          .addOptions(this.distanceOptions())
          .setValue(settings.raceDistance)
          .onChange((value) => void this.save("raceDistance", value));
      });
    this.addTextField(TEXT_FIELDS.raceTime);
    this.addTextField(TEXT_FIELDS.raceDate);
  }

  /** Declarative rows for one service: set up, or replace, disconnect and sync on start. */
  private sourceDefinitions(source: ActivitySource): SettingDefinition[] {
    const { t, settings } = this.plugin;
    const service = t(source.name);
    if (!this.isConnected(source)) {
      return [
        {
          name: `${service}: ${t("settings.sources.set-up")}`,
          desc: t(source.blurb),
          action: () => this.plugin.openConnect(source.id, () => this.refresh()),
        },
      ];
    }
    return [
      {
        name: `${service}: ${t("settings.sources.replace")}`,
        desc: this.status(source),
        action: () => this.plugin.openConnect(source.id, () => this.refresh()),
      },
      {
        name: t("connect.startup"),
        control: {
          type: "toggle",
          key: `${STARTUP_PREFIX}${source.id}`,
          defaultValue: settings.sources[source.id]?.syncOnStartup ?? false,
        },
      },
      {
        name: `${service}: ${t("settings.sources.disconnect")}`,
        action: () => void this.plugin.sources.disconnect(source.id).then(() => this.refresh()),
      },
    ];
  }

  /** Imperative rows for one service, for Obsidian before 1.13. */
  private addSource(source: ActivitySource): void {
    const { t, settings } = this.plugin;
    const connected = this.isConnected(source);
    const row = new Setting(this.containerEl)
      .setName(t(source.name))
      .setDesc(connected ? this.status(source) : t(source.blurb))
      .addButton((button) =>
        button
          .setButtonText(t(connected ? "settings.sources.replace" : "settings.sources.set-up"))
          .onClick(() => this.plugin.openConnect(source.id, () => this.refresh()))
      );
    if (!connected) return;
    row.addButton((button) =>
      button
        .setButtonText(t("settings.sources.disconnect"))
        .onClick(() => void this.plugin.sources.disconnect(source.id).then(() => this.refresh()))
    );
    new Setting(this.containerEl)
      .setName(t("connect.startup"))
      .addToggle((toggle) =>
        toggle
          .setValue(settings.sources[source.id]?.syncOnStartup ?? false)
          .onChange((value) => void this.saveStartup(source.id, value))
      );
  }

  private isConnected(source: ActivitySource): boolean {
    return this.plugin.sources.connected().includes(source);
  }

  /** "Connected. Key expires 12 Mar 2027. Last sync 14 Dec 2026." */
  private status(source: ActivitySource): string {
    const { t, settings } = this.plugin;
    const entry = settings.sources[source.id];
    const day = (date: string) => showDate(date, "dayMonthYear");
    return [
      t("settings.sources.connected"),
      ...(entry?.expires ? [t("settings.sources.expires", { date: day(entry.expires) })] : []),
      ...(entry?.syncedThrough
        ? [t("settings.sources.synced", { date: day(entry.syncedThrough) })]
        : []),
    ].join(" ");
  }

  private async saveStartup(id: string, syncOnStartup: boolean): Promise<void> {
    const { sources } = this.plugin.settings;
    const entry = sources[id];
    if (!entry) return;
    await this.plugin.updateSettings({
      sources: { ...sources, [id]: { ...entry, syncOnStartup } },
    });
  }

  /** Redraws the tab after something other than its own fields changed the settings. */
  private refresh(): void {
    if (requireApiVersion("1.13.0")) this.update();
    else this.display();
  }

  private async fillProfile(): Promise<void> {
    this.savePending();
    await this.plugin.fillProfile();
    this.refresh();
  }

  /** Writes edits still waiting on their debounce, so none is lost or overwritten. */
  private savePending(): void {
    for (const save of this.pending.values()) save.run();
  }

  /** Loads wait for the tab to close: while typing, the profile is half filled in. */
  hide(): void {
    this.savePending();
    void this.plugin.fillLoads();
    super.hide();
  }

  private intensityOptions(): Record<string, string> {
    const { t } = this.plugin;
    return Object.fromEntries(INTENSITY_IDS.map((id) => [id, t(INTENSITY_LABEL[id])]));
  }

  private routeOptions(): Record<string, string> {
    const { t } = this.plugin;
    return Object.fromEntries(ROUTE_SHAPES.map((shape) => [shape, t(ROUTE_SHAPE_LABEL[shape])]));
  }

  private distanceOptions(): Record<string, string> {
    const { t } = this.plugin;
    return {
      "": t("settings.profile.race.none"),
      ...Object.fromEntries(RACE_DISTANCES.map((d) => [d, t(`distance.${d}`)])),
    };
  }

  /** A text input that saves only empty or valid input, and says why it is invalid. */
  private addTextField(field: TextField): void {
    const { t, settings } = this.plugin;
    const desc = field.desc ? t(field.desc) : "";
    const setting = new Setting(this.containerEl).setName(t(field.name)).setDesc(desc);
    setting.addText((text) => {
      text.inputEl.setAttribute("aria-label", t(field.name));
      const stored = settings[field.key];
      text
        .setPlaceholder(t(field.placeholder))
        .setValue(typeof stored === "string" ? stored : "")
        .onChange((value) => {
          const input = value.trim();
          const ok = input === "" || field.valid(input);
          this.showValidity(setting, text.inputEl, ok ? desc : t(field.invalid), ok);
          if (ok) this.saveLater(field.key, input);
        });
    });
  }

  private showValidity(setting: Setting, input: HTMLElement, message: string, ok: boolean): void {
    setting.setDesc(message);
    setting.descEl.toggleClass("clearpace-setting-error", !ok);
    input.setAttribute("aria-invalid", String(!ok));
  }

  private saveLater(key: string, value: unknown): void {
    let save = this.pending.get(key);
    if (!save) {
      save = debounce((next: unknown) => void this.save(key, next), SAVE_DELAY_MS, true);
      this.pending.set(key, save);
    }
    save(value);
  }

  /** Every write goes through readSettings, which drops values of the wrong type or shape. */
  private async save(key: string, value: unknown): Promise<void> {
    const normalised = key === "root" && typeof value === "string" ? normalizePath(value) : value;
    await this.plugin.updateSettings({ [key]: normalised });
  }
}
