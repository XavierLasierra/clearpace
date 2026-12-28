import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { afterEach, expect, it } from "vitest";

const cleanUp = [];
afterEach(() => cleanUp.splice(0).forEach((stop) => stop()));

/** A server standing in for ClearPace; `answer` gets each message and its headers. */
async function serve(answer) {
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    answer(JSON.parse(body), req.headers, res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanUp.push(() => server.close());
  return `http://127.0.0.1:${server.address().port}/mcp`;
}

/** Runs the bridge with these input lines and returns the messages it writes. */
async function bridge(url, ...lines) {
  const child = spawn(process.execPath, [new URL("bridge.mjs", import.meta.url).pathname], {
    env: { CLEARPACE_URL: url, CLEARPACE_TOKEN: "secret" },
  });
  cleanUp.push(() => child.kill());
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stdin.end(`${lines.join("\n")}\n`);
  await new Promise((resolve) => child.on("close", resolve));
  return output
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line));
}

const request = (id, params) =>
  JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params });

it("passes requests on with the token and returns JSON and event replies", async () => {
  const url = await serve((message, headers, res) => {
    const reply = { jsonrpc: "2.0", id: message.id, result: { token: headers.authorization } };
    const text = JSON.stringify(reply);
    res.end(message.id === 1 ? text : `event: message\ndata: ${text}\n\n`);
  });
  const replies = await bridge(url, request(1), request(2));
  expect(replies.map((reply) => reply.id).sort()).toEqual([1, 2]);
  expect(replies[0].result.token).toBe("Bearer secret");
});

it("repeats the protocol version in the headers newer clients need", async () => {
  const url = await serve((message, headers, res) => {
    res.end(JSON.stringify({ id: message.id, result: headers }));
  });
  const params = {
    name: "get_plan",
    _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28" },
  };
  const [reply] = await bridge(url, request(1, params));
  expect(reply.result).toMatchObject({
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": "tools/call",
    "mcp-name": "get_plan",
  });
});

it("says nothing back to a notification", async () => {
  const url = await serve((_message, _headers, res) => res.writeHead(202).end());
  const note = JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" });
  expect(await bridge(url, note, "not json")).toEqual([]);
});

it("explains a refused token and a closed Obsidian", async () => {
  const url = await serve((_message, _headers, res) => res.writeHead(401).end());
  const [refused] = await bridge(url, request(1));
  expect(refused).toMatchObject({ id: 1, error: { message: expect.stringContaining("token") } });
  const [closed] = await bridge("http://127.0.0.1:1/mcp", request(2));
  expect(closed.error.message).toContain("Open Obsidian");
});
