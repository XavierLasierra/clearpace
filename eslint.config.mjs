import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import obsidianmd from "eslint-plugin-obsidianmd";

const NODE_BUILTINS = ["node:*", "fs", "fs/*", "path", "os", "crypto", "child_process", "electron"];

export default defineConfig([
  globalIgnores(["**/node_modules", "**/dist", "**/main.js", "**/esbuild.config.mjs"]),
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ["eslint.config.mjs", "scripts/dev-vault.mjs"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "obsidianmd/ui/sentence-case": ["error", { brands: ["ClearPace", "Garmin"] }],
    },
  },
  {
    files: ["scripts/*.mjs"],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    // D-001: the core is framework-free, so it runs in Obsidian, tests and any future app.
    files: ["packages/core/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["obsidian"], message: "Core must not depend on Obsidian (D-001)." },
            {
              group: ["react", "react-dom", "react/*", "react-dom/*"],
              message: "Core has no UI (D-001).",
            },
            {
              group: NODE_BUILTINS,
              message: "Core must run on mobile: no Node or Electron APIs (D-001).",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        ...["window", "document", "navigator", "localStorage", "fetch", "process", "require"].map(
          (name) => ({
            name,
            message: "Core must not touch the DOM, network or Node globals (D-001).",
          })
        ),
      ],
    },
  },
]);
