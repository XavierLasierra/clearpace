import {
  ACTIVITY_CARD_BLOCK,
  createTranslator,
  dictionaryFor,
  joinPath,
  type NoteIndex,
  PLAN_CARD,
  SESSION_CARD,
  WORKOUT_CARD,
  sourceById,
  type Translate,
  type VaultLayout,
} from "@clearpace/core";
import { getLanguage, Notice, Plugin } from "obsidian";
import { FitReader } from "@/activities/fit-reader";
import { VaultStore } from "@/adapters/vault-store";
import { registerCommands } from "@/commands";
import { ImportService } from "@/import/import-service";
import { localToday } from "@/local-date";
import { AiAppsService } from "@/mcp/ai-apps-service";
import { ExportService } from "@/plans/export-service";
import { NewPlanService } from "@/plans/new-plan-service";
import { RecalculateService } from "@/plans/recalculate-service";
import { SessionEditService } from "@/plans/session-edit-service";
import { WorkoutService } from "@/plans/workout-service";
import type { ViewActions } from "@/preact/view-context";
import { ClearPaceSettingTab } from "@/settings/setting-tab";
import { ConnectModal } from "@/sources/connect-modal";
import { SourceService } from "@/sources/source-service";
import { ProfileService } from "@/settings/profile-service";
import { type ClearPaceSettings, profileFrom, readSettings } from "@/settings/settings";
import { IndexState } from "@/state/index-state";
import { TrainingIndex } from "@/state/training-index";
import { LinkService } from "@/tracking/link-service";
import { MatchService } from "@/tracking/match-service";
import { WeeklyReviewService } from "@/tracking/weekly-review-service";
import { ActivityCardChild } from "@/views/activity-card-child";
import { PlanCardChild } from "@/views/plan-card-child";
import { SessionCardChild } from "@/views/session-card-child";
import { WorkoutCardChild } from "@/views/workout-card-child";
import { TrainingView, VIEW_ICON, VIEW_TYPE_TRAINING } from "@/views/training-view";

const DAY_CHECK_MS = 60_000;
/** Short for a confirmation, long for a summary or an error worth reading. */
const NOTICE_MS = { short: 6000, long: 10_000 } as const;

export default class ClearPacePlugin extends Plugin {
  settings: ClearPaceSettings = readSettings(undefined);
  t: Translate = createTranslator();
  readonly indexState = new IndexState(localToday, () => ({
    profile: profileFrom(this.settings),
    ...(this.settings.hrThresholdBpm > 0 ? { hrThresholdBpm: this.settings.hrThresholdBpm } : {}),
    kept: this.settings.keptAlerts,
    ...(this.settings.lastExport ? { exported: this.settings.lastExport } : {}),
  }));
  /** The core Store over this vault; stateless, so one serves every caller. */
  readonly store = new VaultStore(this.app);
  readonly index = new TrainingIndex(this);
  readonly profile = new ProfileService(this);
  readonly importer = new ImportService(this);
  readonly sources = new SourceService(this);
  readonly matcher = new MatchService(this);
  readonly fitReader = new FitReader(this.app);
  readonly links = new LinkService(this);
  private readonly newPlan = new NewPlanService(this);
  private readonly sessionEdit = new SessionEditService(this);
  readonly workouts = new WorkoutService(this);
  readonly exporter = new ExportService(this);
  private readonly recalc = new RecalculateService(this);
  readonly weeklyReview = new WeeklyReviewService(this);
  readonly aiApps = new AiAppsService(this);

  async onload(): Promise<void> {
    this.t = createTranslator(dictionaryFor(getLanguage()));
    this.settings = readSettings(await this.loadData());
    this.sources.adoptShared();

    this.registerView(VIEW_TYPE_TRAINING, (leaf) => new TrainingView(leaf, this));
    this.registerMarkdownCodeBlockProcessor(ACTIVITY_CARD_BLOCK, (_source, el, ctx) => {
      ctx.addChild(new ActivityCardChild(el, this, ctx.sourcePath));
    });
    this.registerMarkdownCodeBlockProcessor(SESSION_CARD.name, (_source, el, ctx) => {
      ctx.addChild(new SessionCardChild(el, this, ctx.sourcePath));
    });
    this.registerMarkdownCodeBlockProcessor(WORKOUT_CARD.name, (_source, el, ctx) => {
      ctx.addChild(new WorkoutCardChild(el, this, ctx.sourcePath));
    });
    this.registerMarkdownCodeBlockProcessor(PLAN_CARD.name, (_source, el, ctx) => {
      ctx.addChild(new PlanCardChild(el, this, ctx.sourcePath));
    });
    this.addRibbonIcon(VIEW_ICON, this.t("command.open-view"), () => void this.openView());
    registerCommands(this);
    this.addSettingTab(new ClearPaceSettingTab(this.app, this));
    this.registerInterval(window.setInterval(() => this.indexState.checkDay(), DAY_CHECK_MS));

    // Indexing waits for the layout so it never slows down Obsidian's start.
    this.app.workspace.onLayoutReady(() => {
      this.index.watchVault();
      this.registerEvent(this.app.vault.on("create", (file) => this.importer.watch(file)));
      // Dragging a file into the Import folder inside Obsidian is a move, not a create.
      this.registerEvent(this.app.vault.on("rename", (file) => this.importer.watch(file)));
      this.sources.remindExpiry();
      void this.aiApps.restart();
      void this.index.rebuild().then(() => {
        void this.profile.fillLoads();
        this.importer.scanWatchedFolder();
        this.sources.syncOnStartup();
      });
    });
  }

  onunload(): void {
    this.matcher.stop();
    this.sources.stop();
    this.aiApps.stop();
  }

  async updateSettings(changes: Partial<ClearPaceSettings>): Promise<void> {
    const settings = readSettings({ ...this.settings, ...changes });
    const applied = this.applySettings(settings);
    await this.saveData(settings);
    await applied;
  }

  /** Vault sync changed data.json: without this, the next save would undo the other device's edits. */
  async onExternalSettingsChange(): Promise<void> {
    await this.applySettings(readSettings(await this.loadData()));
  }

  private async applySettings(settings: ClearPaceSettings): Promise<void> {
    const previousRoot = this.settings.root;
    this.settings = settings;
    this.indexState.refresh();
    // The view shows the import folder and the service buttons, which follow settings.
    this.rerenderViews();
    if (this.settings.root !== previousRoot) await this.index.rebuild();
  }

  /** Where ClearPace writes, from the current settings. */
  get layout(): VaultLayout {
    return { root: joinPath(this.settings.root) };
  }

  /** What views need from the plugin; links resolve from `sourcePath`. */
  viewActions(sourcePath = ""): ViewActions {
    return {
      t: this.t,
      open: (path) => void this.app.workspace.openLinkText(path, sourcePath, false),
      edit: (path) => this.editSession(path),
      editWorkout: (path) => void this.workouts.editSession(path),
    };
  }

  notify(message: string, length: keyof typeof NOTICE_MS = "short"): void {
    new Notice(message, NOTICE_MS[length]);
  }

  openNewPlan(): void {
    this.newPlan.open();
  }

  /** The connect form for one service, or the list of services when none is given. */
  openConnect(sourceId?: string, onClose?: () => void): void {
    const source = sourceId === undefined ? undefined : sourceById(sourceId);
    new ConnectModal(this.app, this, this.sources, source, onClose).open();
  }

  linkActivity(path: string): void {
    void this.links.chooseSession(path);
  }

  editSession(path: string): void {
    void this.sessionEdit.open(path);
  }

  recalculate(planId: string): void {
    void this.recalc.open(planId);
  }

  /** "Keep plan" on an alert: nothing in the plan changes, the alert is not shown again. */
  async keepPlan(alertId: string): Promise<void> {
    if (this.settings.keptAlerts.includes(alertId)) return;
    await this.updateSettings({ keptAlerts: [...this.settings.keptAlerts, alertId] });
  }

  /** The index once its current rebuild has finished. */
  readyIndex(): Promise<NoteIndex> {
    return this.index.ready();
  }

  async openView(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_TRAINING)[0] ?? null;
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      await leaf?.setViewState({ type: VIEW_TYPE_TRAINING, active: true });
    }
    if (leaf) await workspace.revealLeaf(leaf);
  }

  rerenderViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_TRAINING)) {
      if (leaf.view instanceof TrainingView) leaf.view.render();
    }
  }
}
