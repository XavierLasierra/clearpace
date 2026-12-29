import { Assistant, type AssistantContext, createTranslator } from "@clearpace/core";
import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { type RunningServer, serverUrl, startServer } from "./server";

const running: RunningServer[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((server) => server.close()));
});

async function start(port = 0) {
  const state = { token: "secret" as string | null, edit: true, errors: [] as unknown[] };
  const assistant = new Assistant({
    context: () =>
      Promise.resolve({
        layout: { root: "" },
        share: {},
        t: createTranslator(),
      } as unknown as AssistantContext),
    access: () => ({ edit: state.edit, heartRate: true, runs: true }),
    now: () => 0,
    applied: () => Promise.resolve(),
    failed: (error) => state.errors.push(error),
  });
  const server = await startServer(http, {
    port,
    version: "1.2.3",
    assistant,
    token: () => state.token,
    failed: (error) => state.errors.push(error),
  });
  running.push(server);
  return { state, server, port: server.port };
}

interface Reply {
  readonly status: number;
  readonly headers: http.IncomingHttpHeaders;
  readonly text: string;
}

/** Raw HTTP, since fetch does not let a caller set Host or Origin. */
function send(
  port: number,
  {
    headers = {},
    body = "",
    method = "POST",
    path = "/mcp",
  }: Partial<http.RequestOptions> & {
    headers?: Record<string, string>;
    body?: string;
  } = {}
): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        port,
        host: "127.0.0.1",
        method,
        path,
        headers: {
          Authorization: "Bearer secret",
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          ...headers,
        },
      },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (part: string) => (text += part));
        response.on("end", () =>
          resolve({ status: response.statusCode ?? 0, headers: response.headers, text })
        );
      }
    );
    request.on("error", reject);
    request.end(body);
  });
}

const message = (method: string, params: unknown = {}) =>
  JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });

/** The JSON-RPC reply, sent as plain JSON or as one server-sent event. */
function result({ text }: Reply): Record<string, unknown> {
  const data = /^data: (\{.*)$/m.exec(text)?.[1] ?? text;
  return (JSON.parse(data) as { result: Record<string, unknown> }).result;
}

describe("the MCP server", () => {
  it("introduces itself, lists the tools and calls one", async () => {
    const { port, state } = await start();
    const hello = await send(port, {
      body: message("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
      }),
    });
    expect(result(hello)).toMatchObject({
      serverInfo: { name: "clearpace", version: "1.2.3" },
      instructions: expect.stringContaining("get_overview") as string,
    });
    const { tools } = result(await send(port, { body: message("tools/list") }));
    expect(tools).toContainEqual(
      expect.objectContaining({
        name: "apply_change",
        annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      })
    );
    const call = message("tools/call", {
      name: "explain_method",
      arguments: { topic: "safety" },
    });
    const answer = result(await send(port, { body: call }));
    expect(answer.isError).toBe(false);
    expect(JSON.stringify(answer.content)).toContain("Sources");
    expect(state.errors).toEqual([]);
  });

  it("answers a bad call with an error the AI app can read", async () => {
    const { port } = await start();
    const call = message("tools/call", { name: "get_plan", arguments: {} });
    expect(result(await send(port, { body: call }))).toMatchObject({
      isError: true,
      content: [{ text: expect.stringContaining("plan") as string }],
    });
  });

  it("answers requests it cannot serve without telling the runner", async () => {
    const { port, state } = await start();
    expect((await send(port, { method: "GET" })).status).toBe(405);
    expect((await send(port, { body: "garbage" })).status).toBe(400);
    const wrongType = { body: "{}", headers: { "Content-Type": "text/plain" } };
    expect((await send(port, wrongType)).status).toBe(415);
    expect(state.errors).toEqual([]);
  });

  it("refuses a missing or wrong token, and the old one after a change", async () => {
    const { port, state } = await start();
    const body = message("tools/list");
    for (const Authorization of ["", "Bearer", "Bearer secreT", "Bearer secret2", "secret"]) {
      expect((await send(port, { body, headers: { Authorization } })).status).toBe(401);
    }
    state.token = "new";
    expect((await send(port, { body })).status).toBe(401);
    state.token = null;
    expect((await send(port, { body, headers: { Authorization: "Bearer null" } })).status).toBe(
      401
    );
  });

  it("refuses web pages: foreign Host or Origin, and no CORS headers", async () => {
    const { port } = await start();
    const body = message("tools/list");
    const foreign = [{ Host: "evil.example" }, { Origin: "https://evil.example" }];
    for (const headers of foreign) {
      expect((await send(port, { body, headers })).status).toBe(403);
    }
    const preflight = await send(port, {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" },
    });
    expect(preflight.status).toBe(403);
    const reply = await send(port, { body });
    expect(Object.keys(reply.headers).join()).not.toContain("access-control");
  });

  it("refuses other paths and an oversized body", async () => {
    const { port } = await start();
    expect((await send(port, { path: "/", body: message("tools/list") })).status).toBe(404);
    const body = "x".repeat(1024 * 1024 + 1);
    const refused = send(port, { body }).then(({ status }) => status);
    // The server may drop the connection while the client is still sending.
    expect([413, "dropped"]).toContain(await refused.catch(() => "dropped"));
    const chunked = send(port, { body, headers: { "Transfer-Encoding": "chunked" } });
    expect([413, "dropped"]).toContain(
      await chunked.then(({ status }) => status).catch(() => "dropped")
    );
    expect((await send(port, { body: message("tools/list") })).status).toBe(200);
  });

  it("rejects when the port is taken, and frees it when closed", async () => {
    const { port, server } = await start();
    await expect(start(port)).rejects.toMatchObject({ code: "EADDRINUSE" });
    await server.close();
    running.splice(0);
    expect((await start(port)).port).toBe(port);
  });

  it("gives the address AI apps connect to", () => {
    expect(serverUrl(21097)).toBe("http://127.0.0.1:21097/mcp");
  });
});
