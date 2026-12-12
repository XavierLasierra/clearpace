import { type App, moment, normalizePath } from "obsidian";

const DEFAULT_FORMAT = "YYYY-MM-DD";
const UNSAFE_LINK = /[[\]|#^]/;

/**
 * The parts of Obsidian's internal plugin registry ClearPace reads. Obsidian has no public API
 * for the Daily notes settings, so if this shape changes, links are silently left out.
 */
interface DailyNotesHost {
  internalPlugins?: {
    getPluginById?: (
      id: string
    ) =>
      | { enabled?: boolean; instance?: { options?: { format?: unknown; folder?: unknown } } }
      | null
      | undefined;
  };
}

/**
 * Link target of the daily note for a date (YYYY-MM-DD), read from the Daily notes core
 * plugin's settings; undefined when that plugin is off, so no link is written (TSK-011).
 */
export function dailyNoteLinker(app: App): ((date: string) => string | undefined) | undefined {
  try {
    const plugin = (app as unknown as DailyNotesHost).internalPlugins?.getPluginById?.(
      "daily-notes"
    );
    if (!plugin?.enabled) return undefined;
    const options = plugin.instance?.options ?? {};
    const format =
      typeof options.format === "string" && options.format.trim() !== ""
        ? options.format
        : DEFAULT_FORMAT;
    const folder = typeof options.folder === "string" ? options.folder.trim() : "";
    return (date) => {
      const day = moment(date, DEFAULT_FORMAT, true);
      if (!day.isValid()) return undefined;
      const name = day.format(format);
      // A format that yields link syntax would make a broken link; better none.
      if (UNSAFE_LINK.test(name)) return undefined;
      return folder === "" ? name : normalizePath(`${folder}/${name}`);
    };
  } catch {
    return undefined;
  }
}

/** `{ dailyNote }` for an import or plan context, or nothing when daily notes are off. */
export function dailyNoteOption(app: App): {
  dailyNote?: (date: string) => string | undefined;
} {
  const dailyNote = dailyNoteLinker(app);
  return dailyNote ? { dailyNote } : {};
}
