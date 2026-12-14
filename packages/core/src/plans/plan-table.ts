import { SESSION_TYPES } from "../vault/schema";

type SessionType = (typeof SESSION_TYPES)[number];

/** A session row read from a hand-written plan, before it becomes a note. */
export interface PlanRow {
  readonly line: number;
  readonly date: string;
  readonly type: SessionType;
  readonly title: string;
  readonly distance_m?: number;
  readonly duration_s?: number;
  readonly pace_min_s_per_km?: number;
  readonly pace_max_s_per_km?: number;
}

export interface RowError {
  readonly line: number;
  readonly message: string;
}

export interface PlanTable {
  readonly rows: readonly PlanRow[];
  readonly errors: readonly RowError[];
}

const METRES_PER_KM = 1000;
const SECONDS_PER_MINUTE = 60;

/** Words people use in plans, mapped to ClearPace session types. */
const TYPE_ALIASES: Readonly<Record<string, SessionType>> = {
  "long run": "long",
  "long easy": "long",
  recovery: "recovery",
  "hm pace": "tempo",
  "race pace": "tempo",
  "marathon pace": "steady",
  mp: "steady",
  threshold: "threshold",
  "time trial": "test",
  interval: "intervals",
  reps: "repetition",
  repetitions: "repetition",
};

const HEADERS = {
  date: ["date", "day date", "fecha"],
  type: ["type", "kind", "tipo"],
  title: ["session", "activity", "description", "title", "sesion", "sesión"],
  distance: ["km", "distance", "distance km", "kms"],
  duration: ["duration", "time", "minutes", "min"],
  pace: ["pace", "target pace", "ritmo"],
} as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ESCAPED_PIPE = "\u0000";
const PACE = /(\d{1,2}):(\d{2})/g;

const clean = (cell: string): string =>
  cell
    .replace(/\*\*|__|\*|_|`/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .trim();

export function sessionType(text: string): SessionType | undefined {
  const key = clean(text).toLowerCase();
  if ((SESSION_TYPES as readonly string[]).includes(key)) return key as SessionType;
  return TYPE_ALIASES[key];
}

/** "4:35" or "4:05–4:10" anywhere in the text (after "@" in a title), as seconds per km. */
export function paceRange(text: string): { min: number; max: number } | undefined {
  const paces = [...text.matchAll(PACE)].map(
    ([, m = "0", s = "0"]) => Number(m) * SECONDS_PER_MINUTE + Number(s)
  );
  if (paces.length === 0) return undefined;
  return { min: Math.min(...paces), max: Math.max(...paces) };
}

/** "45", "45:00" or "1:05:00" as seconds; plain numbers are minutes. */
export function parseDuration(text: string): number | undefined {
  const value = clean(text);
  if (/^\d+(\.\d+)?$/.test(value)) return Math.round(Number(value) * SECONDS_PER_MINUTE);
  // m:ss or h:mm:ss; minutes and seconds after the first part are two digits under 60.
  if (!/^\d+(:\d{2}){1,2}$/.test(value)) return undefined;
  const parts = value.split(":").map(Number);
  if (parts.slice(1).some((p) => p >= SECONDS_PER_MINUTE)) return undefined;
  return parts.reduce((total, part) => total * SECONDS_PER_MINUTE + part, 0);
}

function splitRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  // Escaped pipes (\|) belong to wikilink aliases inside cells. No lookbehind: iOS < 16.4.
  return trimmed
    .replace(/\\\|/g, ESCAPED_PIPE)
    .split("|")
    .map((cell) => cell.split(ESCAPED_PIPE).join("|").trim());
}

function splitCsv(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && quoted && line[i + 1] === '"') {
      current += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

function columnIndex(header: readonly string[], names: readonly string[]): number {
  return header.findIndex((cell) => names.includes(clean(cell).toLowerCase()));
}

interface Grid {
  header: string[];
  rows: Array<{ line: number; cells: string[] }>;
}

/** Every Markdown table in the text, with 1-based line numbers. */
function markdownTables(text: string): Grid[] {
  const lines = text.split(/\r?\n/);
  const tables: Grid[] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    const head = lines[i] ?? "";
    const separator = lines[i + 1] ?? "";
    if (!head.trim().startsWith("|") || !/^\s*\|?\s*:?-{3,}/.test(separator)) continue;
    const grid: Grid = { header: splitRow(head), rows: [] };
    let j = i + 2;
    for (; j < lines.length && (lines[j] ?? "").trim().startsWith("|"); j++) {
      grid.rows.push({ line: j + 1, cells: splitRow(lines[j] ?? "") });
    }
    tables.push(grid);
    i = j - 1;
  }
  return tables;
}

function csvGrid(text: string): Grid | undefined {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  const [head, ...rest] = lines;
  if (head === undefined) return undefined;
  return {
    header: splitCsv(head),
    rows: rest.map((line) => ({ line: lines.indexOf(line) + 1, cells: splitCsv(line) })),
  };
}

/**
 * Reads a hand-written plan: the first Markdown table with a Date column, or a CSV file.
 * Required columns: date and type. Optional: session (title), km, duration, pace. A pace
 * written in the title after "@" is used when there is no pace column.
 */
export function parsePlanTable(text: string, format: "markdown" | "csv" = "markdown"): PlanTable {
  const grids =
    format === "csv" ? [csvGrid(text)].filter((g) => g !== undefined) : markdownTables(text);
  const grid = grids.find((g) => columnIndex(g.header, HEADERS.date) >= 0);
  if (!grid) return { rows: [], errors: [{ line: 0, message: "No table with a Date column." }] };

  const col = {
    date: columnIndex(grid.header, HEADERS.date),
    type: columnIndex(grid.header, HEADERS.type),
    title: columnIndex(grid.header, HEADERS.title),
    distance: columnIndex(grid.header, HEADERS.distance),
    duration: columnIndex(grid.header, HEADERS.duration),
    pace: columnIndex(grid.header, HEADERS.pace),
  };
  if (col.type < 0) return { rows: [], errors: [{ line: 0, message: "No Type column." }] };

  const rows: PlanRow[] = [];
  const errors: RowError[] = [];
  for (const { line, cells } of grid.rows) {
    const cell = (index: number): string => (index >= 0 ? clean(cells[index] ?? "") : "");
    const date = cell(col.date);
    if (!ISO_DATE.test(date)) {
      errors.push({ line, message: `Date "${date}" is not YYYY-MM-DD.` });
      continue;
    }
    const type = sessionType(cell(col.type));
    if (!type) {
      errors.push({ line, message: `Unknown session type "${cell(col.type)}".` });
      continue;
    }
    const title = cell(col.title) || cell(col.type);
    const km = Number(cell(col.distance).replace(",", "."));
    const duration = col.duration >= 0 ? parseDuration(cell(col.duration)) : undefined;
    const paceText = col.pace >= 0 ? cell(col.pace) : (title.split("@")[1] ?? "");
    const pace = paceRange(paceText);
    rows.push({
      line,
      date,
      type,
      title,
      ...(cell(col.distance) !== "" && Number.isFinite(km) && km > 0
        ? { distance_m: Math.round(km * METRES_PER_KM) }
        : {}),
      ...(duration === undefined ? {} : { duration_s: duration }),
      ...(pace === undefined ? {} : { pace_min_s_per_km: pace.min, pace_max_s_per_km: pace.max }),
    });
  }
  return { rows, errors };
}
