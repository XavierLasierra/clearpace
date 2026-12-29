import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import esbuild from "esbuild";

const production = process.argv[2] === "production";
const outdir = "dist";
// The one Node module: src/mcp loads it on desktop only, when AI apps are on. No other builtin is
// external: the plugin runs on mobile, so any dependency that needs one must bundle a browser
// polyfill (fit-file-parser brings `buffer`) or the build fails.
const DESKTOP_MODULE = "node:http";

/** Obsidian loads manifest.json from the plugin folder, next to the bundled main.js and styles.css. */
async function copyManifest() {
  await mkdir(outdir, { recursive: true });
  await copyFile("../../manifest.json", `${outdir}/manifest.json`);
}

const ALLOWED_REQUIRES = /^(obsidian|@codemirror\/.+|@lezer\/.+)$/;

/** Fails the build if main.js requires a module Obsidian does not provide on mobile. */
async function assertMobileSafe() {
  const code = await readFile(`${outdir}/main.js`, "utf8");
  const required = [...code.matchAll(/require\("([^"]+)"\)/g)].map((match) => match[1]);
  const unsafe = [...new Set(required)].filter(
    (name) => name !== DESKTOP_MODULE && !ALLOWED_REQUIRES.test(name)
  );
  if (unsafe.length > 0) {
    console.error(`main.js requires modules missing on mobile: ${unsafe.join(", ")}`);
    process.exit(1);
  }
}

/** Fails the build if main.js can create script elements: Obsidian's plugin review rejects it. */
async function assertNoScriptElements() {
  const code = await readFile(`${outdir}/main.js`, "utf8");
  if (/createElement(NS)?\([^)]*["'`]script["'`]/.test(code)) {
    console.error("main.js creates script elements, which Obsidian's plugin review rejects.");
    process.exit(1);
  }
}

/**
 * Puts the licence of every bundled package at the top of main.js: they ask for it, and Obsidian
 * installs no other file that could hold them. Fails the build if a package has no licence file.
 */
async function addLicences({ inputs }) {
  const folders = new Set(
    Object.keys(inputs).flatMap(
      (file) => /^.*node_modules\/(?:@[^/]+\/)?[^/]+(?=\/)/.exec(file)?.[0] ?? []
    )
  );
  const packagesByText = new Map();
  for (const folder of [...folders].sort()) {
    const { name, version } = JSON.parse(await readFile(`${folder}/package.json`, "utf8"));
    const file = (await readdir(folder)).find((entry) => /^licen[cs]e/i.test(entry));
    if (!file) throw new Error(`${name} has no licence file`);
    const text = (await readFile(`${folder}/${file}`, "utf8")).trim().replaceAll("*/", "* /");
    packagesByText.set(text, [...(packagesByText.get(text) ?? []), `${name} ${version}`]);
  }
  const notices = [...packagesByText].map(([text, names]) => `${names.join(", ")}\n\n${text}`);
  const header = `ClearPace, AGPL-3.0-only: https://github.com/XavierLasierra/clearpace\nIt includes these packages:`;
  const code = await readFile(`${outdir}/main.js`, "utf8");
  await writeFile(
    `${outdir}/main.js`,
    `/*!\n${[header, ...notices].join("\n\n---\n\n")}\n*/\n${code}`
  );
}

const context = await esbuild.context({
  entryPoints: { main: "src/main.ts", styles: "src/styles/index.css" },
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*", DESKTOP_MODULE],
  format: "cjs",
  target: "es2022",
  // Obsidian provides modules through require only, so import() has to become require().
  supported: { "dynamic-import": false },
  platform: "browser",
  jsx: "automatic",
  jsxImportSource: "preact/compat",
  logLevel: "info",
  sourcemap: production ? false : "inline",
  minify: production,
  treeShaking: true,
  define: { "process.env.NODE_ENV": JSON.stringify(production ? "production" : "development") },
  outdir,
  metafile: production,
});

await copyManifest();
if (production) {
  const { metafile } = await context.rebuild();
  await context.dispose();
  await assertMobileSafe();
  await assertNoScriptElements();
  await addLicences(metafile);
} else {
  await context.watch();
}
