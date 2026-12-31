import type { ClearPaceNote, MessageKey } from "@clearpace/core";
import { addMissingCards } from "@/activities/card-backfill";
import type ClearPacePlugin from "@/main";

/** Command ids are the message keys that name them, without "command.". */
type CommandId = MessageKey extends infer K
  ? K extends `command.${infer Id}`
    ? Id
    : never
  : never;

export function registerCommands(plugin: ClearPacePlugin): void {
  const add = (id: CommandId, run: () => unknown) =>
    plugin.addCommand({
      id,
      name: plugin.t(`command.${id}`),
      callback: () => void run(),
    });
  /** Offered only while a note of this kind is open. */
  const addForNote = (id: CommandId, kind: ClearPaceNote["kind"], run: (path: string) => unknown) =>
    plugin.addCommand({
      id,
      name: plugin.t(`command.${id}`),
      checkCallback: (checking) => {
        const path = plugin.app.workspace.getActiveFile()?.path;
        if (path === undefined || plugin.index.get(path)?.kind !== kind) return false;
        if (!checking) void run(path);
        return true;
      },
    });

  add("open-view", () => plugin.openView());
  add("new-plan", () => plugin.openNewPlan());
  add("new-workout", () => plugin.workouts.create());
  add("weekly-review", () => plugin.weeklyReview.create());
  addForNote("edit-session", "session", (path) => plugin.editSession(path));
  add("rebuild-index", () => plugin.index.rebuild(true));
  add("import-activities", () => plugin.importer.pickFiles());
  add("export-workouts", () => plugin.exporter.open());
  add("match-activities", () => plugin.matcher.run(true));
  addForNote("link-activity", "activity", (path) => plugin.links.chooseSession(path));
  addForNote("unlink-activity", "activity", (path) => plugin.links.unlink(path));
  add("add-activity-cards", () => addMissingCards(plugin));
  add("sync-services", () => plugin.sources.syncAll());
  add("connect-service", () => plugin.openConnect());
}
