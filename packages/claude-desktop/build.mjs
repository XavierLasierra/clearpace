import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";

// An .mcpb file is a ZIP with a manifest and the server. Its version is the plugin's.
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const { version } = JSON.parse(read("../../manifest.json"));
const manifest = { ...JSON.parse(read("manifest.json")), version };

mkdirSync(new URL("dist/", import.meta.url), { recursive: true });
writeFileSync(
  new URL("dist/clearpace.mcpb", import.meta.url),
  zipSync({
    "manifest.json": strToU8(JSON.stringify(manifest, null, 2)),
    "bridge.mjs": strToU8(read("src/bridge.mjs")),
    LICENSE: strToU8(read("../../LICENSE")),
  })
);
