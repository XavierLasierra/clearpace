import {
  type ActivitySource,
  AI_APPS,
  DEFAULT_ROOT,
  isIsoDate,
  type MessageKey,
  RACE_DISTANCES,
  ROUTE_SHAPES,
  SOURCES,
} from "@clearpace/core";
import {
  type App,
  normalizePath,
  PluginSettingTab,
  type SettingDefinition,
  type SettingDefinitionItem,
} from "obsidian";
import type ClearPacePlugin from "@/main";
import {
  type ClearPaceSettings,
  DEFAULT_SETTINGS,
  HR_MAX_BPM,
  importFolder,
  isHeartRate,
  isPort,
  MAX_PORT,
  MIN_PORT,
  INTENSITY_IDS,
  INTENSITY_LABEL,
  isRaceTime,
  ROUTE_SHAPE_LABEL,
} from "./settings";
import { showDate } from "@/date-format";

/** Control keys of the per-service "sync on start" toggles: "source-startup:garmin". */
const STARTUP_PREFIX = "source-startup:";

/** Control keys the tab answers itself: not saved in the synced settings. */
const AI_ENABLED = "ai-enabled";
const AI_APP = "ai-app";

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
  /** The AI app whose setup the runner is copying. */
  private aiApp: string = AI_APPS[0].id;

  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin
  ) {
    super(app, plugin);
  }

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
            action: () => void this.plugin.profile.fillProfile().then(() => this.update()),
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
      ...(this.plugin.aiApps.available
        ? [
            {
              type: "group" as const,
              heading: t("settings.ai.heading"),
              items: this.aiDefinitions(),
            },
          ]
        : []),
    ];
  }

  getControlValue(key: string): unknown {
    if (key === AI_ENABLED) return this.plugin.aiApps.enabled;
    if (key === AI_APP) return this.aiApp;
    const startup = startupSourceId(key);
    if (startup !== undefined) return this.plugin.settings.sources[startup]?.syncOnStartup ?? false;
    return this.plugin.settings[key as Key];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    if (key === AI_ENABLED) {
      await this.plugin.aiApps.setEnabled(value === true);
      this.update();
      return;
    }
    if (key === AI_APP) {
      this.aiApp = String(value);
      this.update();
      return;
    }
    const startup = startupSourceId(key);
    if (startup !== undefined) await this.saveStartup(startup, value === true);
    else await this.save(key, value);
    if (key === "aiPort") {
      await this.plugin.aiApps.restart();
      this.update();
    }
  }

  /** One switch while off; the setup and what is shared once on. */
  private aiDefinitions(): SettingDefinition[] {
    const { t, aiApps } = this.plugin;
    const enabled: SettingDefinition = {
      name: t("settings.ai.enabled.name"),
      desc: aiApps.problem ?? t("settings.ai.enabled.desc"),
      control: { type: "toggle", key: AI_ENABLED, defaultValue: false },
    };
    if (!aiApps.enabled) return [enabled];
    const app = AI_APPS.find(({ id }) => id === this.aiApp) ?? AI_APPS[0];
    const toggle = (key: Key, name: MessageKey, desc?: MessageKey): SettingDefinition => ({
      name: t(name),
      ...(desc ? { desc: t(desc) } : {}),
      control: { type: "toggle", key, defaultValue: true },
    });
    return [
      enabled,
      {
        name: t("settings.ai.app.name"),
        control: {
          type: "dropdown",
          key: AI_APP,
          options: Object.fromEntries(AI_APPS.map(({ id, name }) => [id, t(name)])),
        },
      },
      {
        name: t("settings.ai.copy.name"),
        desc: t(app.where, { url: aiApps.url }),
        action: () => void aiApps.copySetup(app.id),
      },
      toggle("aiEditPlans", "settings.ai.edit.name", "settings.ai.edit.desc"),
      toggle("aiShareHeartRate", "settings.ai.heart-rate.name"),
      toggle("aiShareRuns", "settings.ai.runs.name"),
      {
        name: t("settings.ai.port.name"),
        desc: t("settings.ai.port.desc"),
        control: {
          type: "number",
          key: "aiPort",
          min: MIN_PORT,
          max: MAX_PORT,
          step: 1,
          validate: (value: number) => (isPort(value) ? undefined : t("settings.ai.port.invalid")),
        },
      },
      {
        name: t("settings.ai.token.name"),
        desc: t("settings.ai.token.desc"),
        action: () => {
          aiApps.replaceToken();
          this.plugin.notify(t("settings.ai.token.done"), "long");
        },
      },
    ];
  }

  /** Rows for one service: set up, or replace, disconnect and sync on start. */
  private sourceDefinitions(source: ActivitySource): SettingDefinition[] {
    const { t, settings } = this.plugin;
    const service = t(source.name);
    if (!this.isConnected(source)) {
      return [
        {
          name: `${service}: ${t("settings.sources.set-up")}`,
          desc: t(source.blurb),
          action: () => this.plugin.openConnect(source.id, () => this.update()),
        },
      ];
    }
    return [
      {
        name: `${service}: ${t("settings.sources.replace")}`,
        desc: this.status(source),
        action: () => this.plugin.openConnect(source.id, () => this.update()),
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
        desc: t("settings.sources.disconnect-desc"),
        action: () => {
          this.plugin.sources.disconnect(source.id);
          this.update();
        },
      },
    ];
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

  /** Loads wait for the tab to close: while typing, the profile is half filled in. */
  hide(): void {
    void this.plugin.profile.fillLoads();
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

  /** Every write goes through readSettings, which drops values of the wrong type or shape. */
  private async save(key: string, value: unknown): Promise<void> {
    const normalised = key === "root" && typeof value === "string" ? normalizePath(value) : value;
    await this.plugin.updateSettings({ [key]: normalised });
  }
}
