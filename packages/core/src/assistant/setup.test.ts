import { describe, expect, it } from "vitest";
import { AI_APPS } from "./setup";

const connection = { url: "http://127.0.0.1:21097/mcp", token: "TOKEN" };
const setup = (id: string) => AI_APPS.find((app) => app.id === id)?.setup(connection) ?? "";

describe("AI_APPS", () => {
  it("gives every app the token, and the address where the app needs it", () => {
    for (const app of AI_APPS) {
      expect(app.setup(connection)).toContain("TOKEN");
      if (app.id !== "claude-desktop") expect(app.setup(connection)).toContain(connection.url);
    }
  });

  it("writes valid JSON for the apps set up with a file", () => {
    const headers = { Authorization: "Bearer TOKEN" };
    expect(JSON.parse(setup("antigravity"))).toEqual({
      mcpServers: { clearpace: { serverUrl: connection.url, headers } },
    });
    expect(JSON.parse(setup("vscode"))).toMatchObject({
      mcpServers: { clearpace: { type: "http", url: connection.url, headers } },
    });
    expect(JSON.parse(setup("grok-build"))).toEqual({
      mcpServers: { clearpace: { url: connection.url, headers } },
    });
  });
});
