/** Vault-relative paths ClearPace writes, under a configurable root (D-002, D-014). */
export interface VaultLayout {
  readonly root: string;
}

export const DEFAULT_ROOT = "ClearPace";

const PLANS = "Plans";
const ACTIVITIES = "Activities";
const WORKOUTS = "Workouts";
const WATCH = "Watch";
const MARKDOWN = ".md";
const UNTITLED = "Untitled";

/** Joins segments with "/" and drops empty ones and stray slashes. */
export function joinPath(...segments: string[]): string {
  return segments
    .flatMap((segment) => segment.split("/"))
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join("/");
}

/** Lowercase ASCII slug: "Half Marathon 2027" becomes "half-marathon-2027". */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** File-name-safe text that keeps case and spaces: strips characters Obsidian or OSes reject. */
export function safeFileName(text: string): string {
  const name = text
    .replace(/[\\/:*?"<>|#^[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
  return name === "" ? UNTITLED : name;
}

export const plansFolder = (layout: VaultLayout): string => joinPath(layout.root, PLANS);

export const planFolder = (layout: VaultLayout, planId: string): string =>
  joinPath(layout.root, PLANS, planId);

export const planNotePath = (layout: VaultLayout, planId: string, name: string): string =>
  joinPath(planFolder(layout, planId), safeFileName(name) + MARKDOWN);

/** "<root>/Plans/<plan>/2026-12-15 Intervals.md" */
export const sessionNotePath = (
  layout: VaultLayout,
  planId: string,
  date: string,
  title: string
): string => joinPath(planFolder(layout, planId), safeFileName(`${date} ${title}`) + MARKDOWN);

/** "<root>/Activities/2026/2026-12-15 Morning run.md" */
export function activityNotePath(layout: VaultLayout, date: string, title: string): string {
  const year = date.slice(0, 4);
  return joinPath(layout.root, ACTIVITIES, year, safeFileName(`${date} ${title}`) + MARKDOWN);
}

export const workoutsFolder = (layout: VaultLayout): string => joinPath(layout.root, WORKOUTS);

/** "<root>/Workouts/6 x 800 m.md" */
export const workoutNotePath = (layout: VaultLayout, name: string): string =>
  joinPath(workoutsFolder(layout), safeFileName(name) + MARKDOWN);

/** Workout files to copy to a watch; apart from "Import", so they are never read as runs. */
export const watchFolder = (layout: VaultLayout): string => joinPath(layout.root, WATCH);

/** Appends " 2", " 3"… before the extension until `taken` says the path is free. */
export async function uniquePath(
  path: string,
  taken: (candidate: string) => Promise<boolean>
): Promise<string> {
  if (!(await taken(path))) return path;
  const stem = path.endsWith(MARKDOWN) ? path.slice(0, -MARKDOWN.length) : path;
  for (let n = 2; ; n++) {
    const candidate = `${stem} ${n}${MARKDOWN}`;
    if (!(await taken(candidate))) return candidate;
  }
}

/** The weekly review note for the week starting on `weekStart` (TSK-011). */
export function reviewNotePath(layout: VaultLayout, weekStart: string): string {
  return joinPath(layout.root, "Reviews", weekStart.slice(0, 4), `${weekStart} Weekly review.md`);
}

/** A wikilink to a vault path or link target, with display text safe inside links and tables. */
export function wikiLink(target: string, text?: string): string {
  const stem = target.replace(/\.md$/, "");
  if (text === undefined) return `[[${stem}]]`;
  const safe = text
    .replace(/[[\]|#^\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return `[[${stem}|${safe}]]`;
}
