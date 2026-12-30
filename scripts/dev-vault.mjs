import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { buildSampleRuns, IMPORT_SUBPATH, localDateInfo } from "./fit-samples.ts";

const MARKER_FILE = ".clearpace-dev-vault";
const DAILY_DAYS = 21;
const PLUGIN_ASSETS = ["main.js", "manifest.json", "styles.css"];

const VAULT_README = `# ClearPace test vault

Run these manual tests:

0. First run: before importing, the training view shows "Get started" with three steps; they tick off as runs and a recent race are added, and the list goes away once there is a plan.
1. Import: run "Import runs" and check one activity note per file, no duplicates on a second run.
2. Match: run "Match runs to plan"; sessions get \`status\` and a \`activity\` link, runs get \`session\`.
3. Training view: "Week" shows the week; "Overview" shows this week, the weeks chart (tap a bar, or use the arrow keys) and the fitness trend; "List" weeks open and close; "Month" moves with ‹ › and the arrow keys, a tapped day lists its rows; "Show" and plan buttons filter both; rows open their notes.
4. New plan: on desktop and phone, date pickers, preview table and "Create plan" work; the plan note opens with its card.
5. Profile and alerts: set resting, threshold and max heart rate and a recent race; read the alert cards.
6. Edit sessions: move one onto the day after a hard session, skip one, swap two; note renamed, warnings clear, a run on a skipped day is outside the plan.
7. Daily notes and weekly review: activity notes end with \`Day: [[...]]\`; "Create weekly review" table and sections.
8. Link by hand: on an activity note run "Link this run to a session", pick another session; then "Unlink this run from the plan" and check matching leaves it out.
9. Recalculate: with an alert showing on a generated plan, add a line to one future session's text, then "Recalculate remaining weeks"; that session stays, untouched ones are replaced, old ones are in the trash.
10. Session card and builder: create a new plan; open an interval session and check the card's chart and steps; "Edit workout", add a repeat, save, and check the distance follows; "Save to library", then start another session from it; "New workout" makes a note under Workouts.
11. Pencil: in a narrow Week grid, the pencil stays inside each session row and opens the edit form.
12. AI apps: turn on "Connect AI apps", copy the Claude Code setup and connect it. Ask for this week; move a session next to a hard one (a warning shows) and apply it; create a plan; turn off "Share heart rate" and check it is gone; quit Obsidian and check the app says it cannot connect.
`;

function parseArgs(argv, repoRoot) {
  let reset = false;
  let outDir = path.join(repoRoot, "dev-vault");

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--reset") {
      reset = true;
    } else if (arg === "--out") {
      const value = argv[++i];
      if (!value) fail("Missing directory after --out.");
      outDir = path.resolve(process.cwd(), value);
    } else if (arg.startsWith("--out=")) {
      const value = arg.slice("--out=".length);
      if (!value) fail("Missing directory after --out=.");
      outDir = path.resolve(process.cwd(), value);
    } else {
      fail(`Unknown argument: ${arg}`);
    }
  }
  return { reset, outDir };
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function writeJson(filePath, value) {
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function copyPluginFiles(repoRoot, outDir, pluginId) {
  const distDir = path.join(repoRoot, "packages", "obsidian-plugin", "dist");
  const targetDir = path.join(outDir, ".obsidian", "plugins", pluginId);
  mkdirSync(targetDir, { recursive: true });
  for (const file of PLUGIN_ASSETS) {
    copyFileSync(path.join(distDir, file), path.join(targetDir, file));
  }
}

function initVault(repoRoot, outDir, pluginId) {
  const now = new Date();
  const obsidianDir = path.join(outDir, ".obsidian");
  const dailyDir = path.join(outDir, "Daily");
  const importDir = path.join(outDir, ...IMPORT_SUBPATH);

  mkdirSync(obsidianDir, { recursive: true });
  mkdirSync(dailyDir, { recursive: true });
  mkdirSync(importDir, { recursive: true });

  writeFileSync(path.join(outDir, MARKER_FILE), "ClearPace throwaway test vault.\n", "utf8");
  copyPluginFiles(repoRoot, outDir, pluginId);
  writeJson(path.join(obsidianDir, "community-plugins.json"), [pluginId]);
  writeJson(path.join(obsidianDir, "core-plugins.json"), { "daily-notes": true });
  writeJson(path.join(obsidianDir, "daily-notes.json"), {
    folder: "Daily",
    format: "YYYY-MM-DD",
  });

  for (let daysAgo = DAILY_DAYS - 1; daysAgo >= 0; daysAgo--) {
    const { date } = localDateInfo(now, daysAgo);
    writeFileSync(path.join(dailyDir, `${date}.md`), `# ${date}\n`, "utf8");
  }

  for (const sample of buildSampleRuns(now)) {
    writeFileSync(path.join(importDir, sample.filename), sample.bytes);
  }

  writeFileSync(path.join(outDir, "README.md"), VAULT_README, "utf8");
}

function main() {
  const repoRoot = path.resolve(import.meta.dirname, "..");
  const { reset, outDir } = parseArgs(process.argv.slice(2), repoRoot);
  const markerPath = path.join(outDir, MARKER_FILE);

  if (reset && existsSync(outDir)) {
    if (!existsSync(markerPath)) {
      fail(`Refusing to reset ${outDir}: missing ${MARKER_FILE} marker file.`);
    }
    rmSync(outDir, { recursive: true, force: true });
  }

  const manifest = JSON.parse(readFileSync(path.join(repoRoot, "manifest.json"), "utf8"));
  const pluginId = manifest.id;

  execFileSync("pnpm", ["build"], { cwd: repoRoot, stdio: "inherit" });

  const isFresh = !existsSync(outDir) || readdirSync(outDir).length === 0;
  if (isFresh) {
    initVault(repoRoot, outDir, pluginId);
  } else {
    copyPluginFiles(repoRoot, outDir, pluginId);
  }

  console.log(outDir);
  console.log("Open this folder as a vault in Obsidian, then trust the plugin.");
}

main();
