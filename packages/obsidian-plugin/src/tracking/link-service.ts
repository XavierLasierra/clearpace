import {
  activePlanIds,
  addDays,
  type AnyMatchPatch,
  applyMatchPatches,
  type LinkInput,
  linkPatches,
  type NoteIndex,
  type SessionNote,
  unlinkPatches,
} from "@clearpace/core";
import { type App, moment, Notice, SuggestModal } from "obsidian";
import { VaultStore } from "@/adapters/vault-store";
import { localToday } from "@/local-date";
import type ClearPacePlugin from "@/main";

const NOTICE_MS = 6000;
/** Sessions this many days either side of the run are offered. */
const LINK_WINDOW_DAYS = 7;

type Option = readonly [path: string, session: SessionNote];

const notesOf = (index: NoteIndex): LinkInput => ({
  sessions: index.sessions(),
  activities: index.activities(),
});

/** Links an activity to a session by hand, or unlinks it (TSK-009, rematch by hand). */
export class LinkService {
  constructor(private readonly plugin: ClearPacePlugin) {}

  /** Offers the active plans' sessions near the run's date, closest date first. */
  async chooseSession(activityPath: string): Promise<void> {
    const { plugin } = this;
    const index = await plugin.readyIndex();
    const note = index.get(activityPath);
    if (note?.kind !== "activity") return;
    const plans = activePlanIds(
      index.plans().map(([, plan]) => plan),
      localToday()
    );
    const from = addDays(note.date, -LINK_WINDOW_DAYS);
    const to = addDays(note.date, LINK_WINDOW_DAYS);
    const distance = (date: string) => Math.abs(moment(date).diff(moment(note.date), "days"));
    const options = index
      .sessions()
      .filter(([, s]) => plans.has(s.plan) && s.date >= from && s.date <= to)
      .sort(([pa, a], [pb, b]) => distance(a.date) - distance(b.date) || pa.localeCompare(pb));
    if (options.length === 0) {
      new Notice(plugin.t("link.no-sessions"), NOTICE_MS);
      return;
    }
    new SessionSuggestModal(
      plugin.app,
      plugin,
      options,
      (path) => void this.apply(() => linkPatches(notesOf(index), activityPath, path))
    ).open();
  }

  async unlink(activityPath: string): Promise<void> {
    const index = await this.plugin.readyIndex();
    await this.apply(() => unlinkPatches(notesOf(index), activityPath));
  }

  private async apply(patches: () => AnyMatchPatch[]): Promise<void> {
    const { plugin } = this;
    const result = await applyMatchPatches(new VaultStore(plugin.app), patches());
    const failure = result.failed[0];
    new Notice(
      failure === undefined
        ? plugin.t("link.saved")
        : plugin.t("match.failed-note", { path: failure.path, reason: failure.reason }),
      NOTICE_MS
    );
    plugin.matcher.schedule();
  }
}

class SessionSuggestModal extends SuggestModal<Option> {
  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    private readonly options: readonly Option[],
    private readonly onChoose: (path: string) => void
  ) {
    super(app);
    this.setPlaceholder(plugin.t("link.choose"));
  }

  getSuggestions(query: string): Option[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return this.options.filter(([, s]) =>
      words.every((word) => this.label(s).toLowerCase().includes(word))
    );
  }

  renderSuggestion([, session]: Option, el: HTMLElement): void {
    el.setText(this.label(session));
  }

  onChooseSuggestion([path]: Option): void {
    this.onChoose(path);
  }

  private label(session: SessionNote): string {
    return `${moment(session.date).format("ddd D MMM")} · ${session.title} (${this.plugin.t(
      `session-type.${session.type}`
    )})`;
  }
}
