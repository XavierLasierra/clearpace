import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import obsidianmd from "eslint-plugin-obsidianmd";

const NODE_BUILTINS = ["node:*", "fs", "fs/*", "path", "os", "crypto", "child_process", "electron"];

export default defineConfig([
  globalIgnores([
    "**/node_modules",
    "**/dist",
    "**/main.js",
    "**/esbuild.config.mjs",
    "**/vitest.config.mjs",
  ]),
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            "eslint.config.mjs",
            "scripts/dev-vault.mjs",
            "packages/claude-desktop/*.mjs",
            "packages/claude-desktop/src/*.mjs",
          ],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "obsidianmd/ui/sentence-case": ["error", { brands: ["ClearPace", "Garmin"] }],
    },
  },
  {
    files: ["scripts/*.mjs", "packages/claude-desktop/**/*.mjs"],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    // Runs in Claude Desktop, not in Obsidian.
    files: ["packages/claude-desktop/**/*.mjs"],
    rules: { "obsidianmd/no-nodejs-modules": "off", "no-restricted-globals": "off" },
  },
  {
    // Node's types are there for src/mcp and tests, but the plugin also runs on mobile.
    files: ["packages/obsidian-plugin/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...["process", "require", "Buffer", "global", "setImmediate", "__dirname"].map((name) => ({
          name,
          message: "The plugin must run on mobile: no Node globals.",
        })),
      ],
    },
  },
  {
    // The core is framework-free, so it runs in Obsidian, tests and any future app.
    files: ["packages/core/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["obsidian"], message: "Core must not depend on Obsidian." },
            {
              group: ["preact", "preact/*", "react", "react-dom", "react/*", "react-dom/*"],
              message: "Core has no UI.",
            },
            {
              group: NODE_BUILTINS,
              message: "Core must run on mobile: no Node or Electron APIs.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        ...["window", "document", "navigator", "localStorage", "fetch", "process", "require"].map(
          (name) => ({
            name,
            message: "Core must not touch the DOM, network or Node globals.",
          })
        ),
      ],
    },
  },
]);
