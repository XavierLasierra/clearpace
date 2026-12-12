import { builtinModules } from "node:module";
import { copyFile, mkdir } from "node:fs/promises";
import esbuild from "esbuild";

const production = process.argv[2] === "production";
const outdir = "dist";

/** Obsidian loads main.js, manifest.json and styles.css side by side from the plugin folder. */
async function copyAssets() {
  await mkdir(outdir, { recursive: true });
  await copyFile("../../manifest.json", `${outdir}/manifest.json`);
  await copyFile("styles.css", `${outdir}/styles.css`);
}

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: [
    "obsidian",
    "electron",
    "@codemirror/*",
    "@lezer/*",
    ...builtinModules,
    ...builtinModules.map((name) => `node:${name}`),
  ],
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
} else {
  await context.watch();
}
