import {
  createMcpHandler,
  localhostAllowedHostnames,
  localhostAllowedOrigins,
  McpServer,
  validateHostHeader,
  validateOriginHeader,
} from "@modelcontextprotocol/server";
import { type Assistant, ASSISTANT_INSTRUCTIONS } from "@clearpace/core";
import type * as Http from "node:http";

/** Only this computer can connect. */
const HOST = "127.0.0.1";
const PATH = "/mcp";
/** Far above any real change: 50 edited workouts are a few hundred kilobytes. */
const MAX_BODY_BYTES = 1024 * 1024;
const REQUEST_TIMEOUT_MS = 30_000;

export interface McpServerOptions {
  readonly port: number;
  readonly version: string;
  readonly assistant: Assistant;
  /** Read on every request, so a new token shuts out the old one at once. */
  readonly token: () => string | null;
  readonly failed: (error: unknown) => void;
}

export interface RunningServer {
  readonly port: number;
  readonly close: () => Promise<void>;
}

export const serverUrl = (port: number): string => `http://${HOST}:${port}${PATH}`;

/** Serves the assistant's tools over MCP. Rejects when the port cannot be opened. */
export async function startServer(
  { createServer }: Pick<typeof Http, "createServer">,
  options: McpServerOptions
): Promise<RunningServer> {
  // The SDK's own errors are requests it refused: the AI app gets the reason, so the runner is
  // not told. A tool that fails reports through the assistant.
  const handler = createMcpHandler(() => protocolServer(options), {
    maxRequestBodySize: MAX_BODY_BYTES,
  });
  const server = createServer({ requestTimeout: REQUEST_TIMEOUT_MS }, (req, res) => {
    answer(req, options.token(), handler.fetch)
      .then((response) => send(response, res))
      .catch((error: unknown) => {
        options.failed(error);
        if (res.headersSent) res.destroy();
        else res.writeHead(500).end();
      });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, HOST, () => {
      server.off("error", reject);
      server.on("error", options.failed);
      resolve();
    });
  });
  const address = server.address();
  return {
    port: typeof address === "object" && address ? address.port : options.port,
    close: async () => {
      await handler.close();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    },
  };
}

/** The tools as MCP messages; the core checks every argument, so nothing is checked twice. */
function protocolServer({ assistant, version }: McpServerOptions): McpServer {
  const mcp = new McpServer(
    { name: "clearpace", title: "ClearPace", version },
    { capabilities: { tools: {} }, instructions: ASSISTANT_INSTRUCTIONS }
  );
  const { server } = mcp;
  server.setRequestHandler("tools/list", () => ({
    tools: assistant.tools().map(({ readOnly, inputSchema, ...tool }) => ({
      ...tool,
      inputSchema: { ...inputSchema, type: "object" as const },
      annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly, openWorldHint: false },
    })),
  }));
  server.setRequestHandler("tools/call", async ({ params }) => {
    const result = await assistant.call(params.name, params.arguments);
    return {
      content: [{ type: "text", text: result.ok ? JSON.stringify(result.data) : result.message }],
      isError: !result.ok,
    };
  });
  return mcp;
}

async function answer(
  req: Http.IncomingMessage,
  token: string | null,
  serve: (request: Request) => Promise<Response>
): Promise<Response> {
  // A web page could reach a local port through DNS rebinding; these headers give it away. They
  // are read here because Obsidian's browser engine leaves them out of a Request.
  const local =
    validateHostHeader(req.headers.host, localhostAllowedHostnames()).ok &&
    validateOriginHeader(req.headers.origin, localhostAllowedOrigins()).ok;
  if (!local) return new Response(null, { status: 403 });
  const url = new URL(req.url ?? "/", `http://${HOST}`);
  if (url.pathname !== PATH) return new Response(null, { status: 404 });
  if (token === null || !sameText(req.headers.authorization ?? "", `Bearer ${token}`)) {
    return new Response(null, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  const method = req.method ?? "GET";
  if (method !== "POST") return serve(new Request(url, { method, headers }));
  const body = await readBody(req);
  if (body === undefined) return new Response(null, { status: 413 });
  return serve(new Request(url, { method, headers, body }));
}

/** Compares every character, so the time taken says nothing about the token. */
function sameText(a: string, b: string): boolean {
  let difference = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

/** The body, or undefined when it is over the limit. */
async function readBody(req: Http.IncomingMessage): Promise<string | undefined> {
  if (Number(req.headers["content-length"] ?? 0) > MAX_BODY_BYTES) return undefined;
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for await (const chunk of req as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) return undefined;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

async function send(response: Response, res: Http.ServerResponse): Promise<void> {
  res.writeHead(response.status, Object.fromEntries(response.headers));
  const reader = response.body?.getReader();
  if (reader) {
    res.once("close", () => void reader.cancel().catch(() => undefined));
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      res.write(part.value);
    }
  }
  res.end();
}
