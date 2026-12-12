import { copyFile, mkdir, readFile } from "node:fs/promises";
import esbuild from "esbuild";

const production = process.argv[2] === "production";
const outdir = "dist";
// Node builtins are not external: the plugin runs on mobile (D-001), so any dependency that
// needs one must bundle a browser polyfill (fit-file-parser brings `buffer`) or the build fails.

/** Obsidian loads main.js, manifest.json and styles.css side by side from the plugin folder. */
async function copyAssets() {
  await mkdir(outdir, { recursive: true });
  await copyFile("../../manifest.json", `${outdir}/manifest.json`);
  await copyFile("styles.css", `${outdir}/styles.css`);
}

const ALLOWED_REQUIRES = /^(obsidian|@codemirror\/.+|@lezer\/.+)$/;

/** Fails the build if main.js requires a module Obsidian does not provide on mobile. */
async function assertMobileSafe() {
  const code = await readFile(`${outdir}/main.js`, "utf8");
  const required = [...code.matchAll(/require\("([^"]+)"\)/g)].map((match) => match[1]);
  const unsafe = [...new Set(required)].filter((name) => !ALLOWED_REQUIRES.test(name));
  if (unsafe.length > 0) {
    console.error(`main.js requires modules missing on mobile: ${unsafe.join(", ")}`);
    process.exit(1);
  }
}

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  format: "cjs",
  target: "es2022",
  platform: "browser",
  jsx: "automatic",
  logLevel: "info",
  sourcemap: production ? false : "inline",
  minify: production,
  treeShaking: true,
  define: { "process.env.NODE_ENV": JSON.stringify(production ? "production" : "development") },
  outfile: `${outdir}/main.js`,
});

await copyAssets();
if (production) {
  await context.rebuild();
  await context.dispose();
  await assertMobileSafe();
} else {
  await context.watch();
}
