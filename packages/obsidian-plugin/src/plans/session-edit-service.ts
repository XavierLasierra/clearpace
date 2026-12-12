import { addDays, editSession, joinPath, type SessionNote, swapSessions } from "@clearpace/core";
import { moment, Notice } from "obsidian";
import { VaultStore } from "@/adapters/vault-store";
import type ClearPacePlugin from "@/main";
import { type SessionEditResult, SessionEditModal } from "./session-edit-modal";

const NOTICE_MS = 6000;
/** Sessions this many days either side can swap with the one being edited. */
const SWAP_WINDOW_DAYS = 14;

/** Opens the edit form for a session and writes the change (TSK-027). */
export class SessionEditService {
  constructor(private readonly plugin: ClearPacePlugin) {}

  async open(path: string): Promise<void> {
    const { plugin } = this;
    const index = await plugin.readyIndex();
    const note = index.get(path);
    if (note?.kind !== "session") return;
    const from = addDays(note.date, -SWAP_WINDOW_DAYS);
    const to = addDays(note.date, SWAP_WINDOW_DAYS);
    const options = index
      .sessions(note.plan)
      .filter(([p, s]) => p !== path && s.type !== "race" && s.date >= from && s.date <= to)
      .sort(([, a], [, b]) => a.date.localeCompare(b.date))
      .map(([p, s]) => [p, `${moment(s.date).format("ddd D MMM")} · ${s.title}`] as const);
    new SessionEditModal(plugin.app, plugin, note, options, (result) =>
      this.save(path, note, result)
    ).open();
  }

  /** Writes the change from the notes as they are now; a failure closes the form with a notice. */
  private async save(
    path: string,
    _opened: SessionNote,
    { changes, swapWith }: SessionEditResult
  ): Promise<string | undefined> {
    const { plugin } = this;
    const store = new VaultStore(plugin.app);
    const layout = { root: joinPath(plugin.settings.root) };
    try {
      const index = await plugin.readyIndex();
      const session = index.get(path);
      if (session?.kind !== "session") throw new Error(path);
      let current = path;
      if (swapWith !== undefined) {
        const other = index.get(swapWith);
        if (other?.kind !== "session") throw new Error(swapWith);
        [current] = await swapSessions(store, layout, [path, session], [swapWith, other]);
      }
      if (Object.keys(changes).length > 0) await editSession(store, layout, current, changes);
      new Notice(plugin.t("session-edit.saved"), NOTICE_MS);
    } catch (error) {
      // Part of a change may be written already, so the form's view of the notes is stale.
      new Notice(
        plugin.t("session-edit.failed", {
          reason: error instanceof Error ? error.message : String(error),
        }),
        NOTICE_MS
      );
    }
    plugin.matcher.schedule();
    return undefined;
  }
}
