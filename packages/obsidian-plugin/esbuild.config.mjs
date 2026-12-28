import { copyFile, mkdir, readFile } from "node:fs/promises";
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
  logLevel: "info",
  sourcemap: production ? false : "inline",
  minify: production,
  treeShaking: true,
  define: { "process.env.NODE_ENV": JSON.stringify(production ? "production" : "development") },
  outdir,
});

await copyManifest();
if (production) {
  await context.rebuild();
  await context.dispose();
  await assertMobileSafe();
} else {
  await context.watch();
}
