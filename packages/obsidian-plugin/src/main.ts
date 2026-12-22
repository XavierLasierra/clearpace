import {
  ACTIVITY_CARD_BLOCK,
  createTranslator,
  dictionaryFor,
  estimateProfile,
  fillMissingLoads,
  joinPath,
  NoteIndex,
  SESSION_CARD,
  WORKOUT_CARD,
  sourceById,
  type Translate,
  type VaultLayout,
} from "@clearpace/core";
import { getLanguage, Notice, Plugin, type TAbstractFile, TFile, TFolder } from "obsidian";
import { addMissingCards } from "@/activities/card-backfill";
import { FitReader } from "@/activities/fit-reader";
import { VaultStore } from "@/adapters/vault-store";
import { ImportService } from "@/import/import-service";
import { localToday } from "@/local-date";
import { ExportService } from "@/plans/export-service";
import { NewPlanService } from "@/plans/new-plan-service";
import { RecalculateService } from "@/plans/recalculate-service";
import { SessionEditService } from "@/plans/session-edit-service";
import { WorkoutService } from "@/plans/workout-service";
import type { ViewActions } from "@/react/view-context";
import { ClearPaceSettingTab } from "@/settings/setting-tab";
import { ConnectModal } from "@/sources/connect-modal";
import { SourceService } from "@/sources/source-service";
import {
  type ClearPaceSettings,
  emptyFieldEstimates,
  profileFrom,
  readSettings,
} from "@/settings/settings";
import { IndexState } from "@/state/index-state";
import { LinkService } from "@/tracking/link-service";
import { MatchService } from "@/tracking/match-service";
import { WeeklyReviewService } from "@/tracking/weekly-review-service";
import { ActivityCardChild } from "@/views/activity-card-child";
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
  }));
  /** The core Store over this vault; stateless, so one serves every caller. */
  readonly store = new VaultStore(this.app);
  readonly importer = new ImportService(this);
  readonly sources = new SourceService(this);
  readonly matcher = new MatchService(this);
  readonly fitReader = new FitReader(this.app);
  private readonly links = new LinkService(this);
  private readonly newPlan = new NewPlanService(this);
  private readonly sessionEdit = new SessionEditService(this);
  readonly workouts = new WorkoutService(this);
  readonly exporter = new ExportService(this);
  private readonly recalc = new RecalculateService(this);
  private readonly weeklyReview = new WeeklyReviewService(this);
  private index: NoteIndex | null = null;
  private indexBuild: Promise<NoteIndex> | null = null;
  /** False while a rebuild runs, so single-note updates do not publish a half-built index. */
  private indexReady = false;

  async onload(): Promise<void> {
    this.t = createTranslator(dictionaryFor(getLanguage()));
    this.settings = readSettings(await this.loadData());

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
    this.addRibbonIcon(VIEW_ICON, this.t("command.open-view"), () => void this.activateView());
    this.addCommand({
      id: "open-view",
      name: this.t("command.open-view"),
      callback: () => void this.activateView(),
    });
    this.addCommand({
      id: "new-plan",
      name: this.t("command.new-plan"),
      callback: () => this.openNewPlan(),
    });
    this.addCommand({
      id: "new-workout",
      name: this.t("command.new-workout"),
      callback: () => void this.workouts.create(),
    });
    this.addCommand({
      id: "weekly-review",
      name: this.t("command.weekly-review"),
      callback: () => void this.weeklyReview.create(),
    });
    this.addCommand({
      id: "edit-session",
      name: this.t("command.edit-session"),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const note = file ? this.index?.get(file.path) : undefined;
        if (!file || note?.kind !== "session") return false;
        if (!checking) this.editSession(file.path);
        return true;
      },
    });
    this.addCommand({
      id: "rebuild-index",
      name: this.t("command.rebuild-index"),
      callback: () => void this.rebuildIndex(true),
    });
    this.addCommand({
      id: "import-activities",
      name: this.t("command.import-activities"),
      callback: () => this.importer.pickFiles(),
    });
    this.addCommand({
      id: "export-workouts",
      name: this.t("command.export-workouts"),
      callback: () => void this.exporter.run(),
    });
    this.addCommand({
      id: "match-activities",
      name: this.t("command.match-activities"),
      callback: () => void this.matcher.run(true),
    });
    this.addCommand({
      id: "link-activity",
      name: this.t("command.link-activity"),
      checkCallback: (checking) =>
        this.onActiveActivity(checking, (path) => {
          void this.links.chooseSession(path);
        }),
    });
    this.addCommand({
      id: "unlink-activity",
      name: this.t("command.unlink-activity"),
      checkCallback: (checking) =>
        this.onActiveActivity(checking, (path) => {
          void this.links.unlink(path);
        }),
    });
    this.addCommand({
      id: "add-activity-cards",
      name: this.t("command.add-activity-cards"),
      callback: () => void addMissingCards(this),
    });
    this.addCommand({
      id: "sync-services",
      name: this.t("command.sync-services"),
      callback: () => void this.sources.syncAll(),
    });
    this.addCommand({
      id: "connect-service",
      name: this.t("command.connect-service"),
      callback: () => this.openConnect(),
    });
    this.addSettingTab(new ClearPaceSettingTab(this.app, this));
    this.registerInterval(window.setInterval(() => this.indexState.checkDay(), DAY_CHECK_MS));

    // Indexing waits for the layout so it never slows down Obsidian's start.
    this.app.workspace.onLayoutReady(() => {
      this.registerVaultEvents();
      this.sources.remindExpiry();
      void this.rebuildIndex(false).then(() => {
        void this.fillLoads();
        this.importer.scanWatchedFolder();
        void this.sources.syncAll(true);
      });
    });
  }

  onunload(): void {
    this.matcher.stop();
  }

  async updateSettings(changes: Partial<ClearPaceSettings>): Promise<void> {
    const previousRoot = this.settings.root;
    this.settings = readSettings({ ...this.settings, ...changes });
    await this.saveData(this.settings);
    this.indexState.refresh();
    // The view shows the import folder and the service buttons, which follow settings.
    this.rerenderViews();
    if (this.settings.root !== previousRoot) await this.rebuildIndex(false);
  }

  /** Estimates the profile fields left empty from the runs, when the runner asks for it. */
  async fillProfile(): Promise<void> {
    const index = await this.readyIndex();
    const { hrMaxBpm } = this.settings;
    const estimate = estimateProfile(
      index.activities().map(([, activity]) => activity),
      localToday(),
      hrMaxBpm > 0 ? hrMaxBpm : undefined
    );
    const changes = emptyFieldEstimates(this.settings, estimate);
    if (Object.keys(changes).length === 0) {
      this.notify(this.t("settings.profile.fill.nothing"));
      return;
    }
    await this.updateSettings(changes);
    this.notify(this.t("settings.profile.fill.done"));
  }

  /** Gives runs imported before the profile was filled in their training load. */
  async fillLoads(): Promise<void> {
    let index: NoteIndex;
    try {
      index = await this.readyIndex();
    } catch {
      return; // The training view already shows why the index failed; the next start tries again.
    }
    const count = await fillMissingLoads(this.store, index, profileFrom(this.settings));
    if (count > 0) this.notify(this.t("settings.profile.load-filled", { count }));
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
  async readyIndex(): Promise<NoteIndex> {
    if (this.index && this.indexReady) return this.index;
    if (this.indexBuild) return this.indexBuild;
    await this.rebuildIndex(false);
    if (!this.index) throw new Error("ClearPace: the training index is not available.");
    return this.index;
  }

  private async rebuildIndex(notify: boolean): Promise<void> {
    const index = new NoteIndex(this.store, this.settings.root);
    this.index = index;
    this.indexBuild = index.rebuild().then(() => index);
    this.indexReady = false;
    this.indexState.loading();
    try {
      await this.indexBuild;
      if (this.index !== index) return; // a newer rebuild started meanwhile
      this.indexReady = true;
      this.indexState.ready(index);
      if (notify) this.notify(this.t("notice.index-rebuilt", { count: index.size }));
    } catch (error) {
      if (this.index === index) this.indexState.failed(error);
    }
  }

  private registerVaultEvents(): void {
    const update = async (change: (index: NoteIndex) => Promise<void> | void) => {
      const index = this.index;
      if (!index) return;
      await change(index);
      if (this.index === index && this.indexReady) this.indexState.ready(index);
    };
    // A folder move or delete may touch many notes at once: re-read everything.
    const touchesRoot = (folder: TAbstractFile, oldPath?: string): boolean => {
      const root = this.settings.root;
      return [folder.path, oldPath].some(
        (path) =>
          path !== undefined &&
          (path === root || this.index?.contains(path) === true || root.startsWith(`${path}/`))
      );
    };
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (this.index?.contains(file.path)) void update((index) => index.refresh(file.path));
      })
    );
    this.registerEvent(this.app.vault.on("create", (file) => this.importer.watch(file)));
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (file instanceof TFolder && touchesRoot(file)) void this.rebuildIndex(false);
        else if (file instanceof TFile && this.index?.contains(file.path)) {
          void update((index) => index.remove(file.path));
        }
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (file instanceof TFolder) {
          if (touchesRoot(file, oldPath)) void this.rebuildIndex(false);
          return;
        }
        if (!(file instanceof TFile)) return;
        // Dragging a file into the Import folder inside Obsidian is a move, not a create.
        this.importer.watch(file);
        if (this.index?.contains(file.path) || this.index?.contains(oldPath)) {
          void update((index) => index.rename(oldPath, file.path));
        }
      })
    );
  }

  /** Command check for the open note being an activity; runs `action` when not just checking. */
  private onActiveActivity(checking: boolean, action: (path: string) => void): boolean {
    const file = this.app.workspace.getActiveFile();
    if (!file || this.index?.get(file.path)?.kind !== "activity") return false;
    if (!checking) action(file.path);
    return true;
  }

  private async activateView(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_TRAINING)[0] ?? null;
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      await leaf?.setViewState({ type: VIEW_TYPE_TRAINING, active: true });
    }
    if (leaf) await workspace.revealLeaf(leaf);
  }

  private rerenderViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_TRAINING)) {
      if (leaf.view instanceof TrainingView) leaf.view.render();
    }
  }
}
