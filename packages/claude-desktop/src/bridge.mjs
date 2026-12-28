// Claude Desktop talks to local servers over stdin and stdout, one JSON message per line.
// ClearPace listens on a local HTTP port inside Obsidian. This passes messages between the two.

const { CLEARPACE_URL: url = "", CLEARPACE_TOKEN: token = "" } = process.env;
const TIMEOUT_MS = 60_000;
const UNREACHABLE =
  "ClearPace cannot be reached. Open Obsidian and check that Settings → ClearPace → Connect AI apps is on, then restart Claude Desktop.";
const REFUSED =
  "ClearPace refused the token. Copy it again in Obsidian under Settings → ClearPace → AI apps, and enter it in this extension's settings.";
/** JSON-RPC's code for an error inside the server. */
const INTERNAL_ERROR = -32603;
const PROTOCOL_VERSION = "io.modelcontextprotocol/protocolVersion";

/** The headers newer protocol versions want repeated from the message. */
function protocolHeaders({ method, params }) {
  const version = params?._meta?.[PROTOCOL_VERSION];
  if (typeof version !== "string") return {};
  return {
    "MCP-Protocol-Version": version,
    "Mcp-Method": method,
    ...(typeof params.name === "string" ? { "Mcp-Name": params.name } : {}),
  };
}

/** The messages in a reply: one JSON body, or the data of each server-sent event. */
function messagesIn(text) {
  if (text.trim() === "") return [];
  if (text.trimStart().startsWith("{")) return [text.trim()];
  return text.split(/\r?\n\r?\n/).flatMap((event) => {
    const data = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice("data:".length).trimStart())
      .join("\n");
    return data === "" ? [] : [data];
  });
}

async function forward(message) {
  let reply = UNREACHABLE;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...protocolHeaders(message),
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const messages = messagesIn(await response.text()).map((text) => JSON.parse(text));
    if (messages.length > 0) {
      for (const each of messages) write(each);
      return;
    }
    if (response.status === 401) reply = REFUSED;
  } catch (error) {
    process.stderr.write(`${String(error)}\n`);
  }
  // Only a request, which has an id and a method, waits for an answer.
  if (message.id === undefined || message.method === undefined) return;
  write({ jsonrpc: "2.0", id: message.id, error: { code: INTERNAL_ERROR, message: reply } });
}

function write(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

let waiting = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  const lines = (waiting + chunk).split("\n");
  waiting = lines.pop() ?? "";
  for (const line of lines) {
    if (line.trim() === "") continue;
    try {
      void forward(JSON.parse(line));
    } catch {
      process.stderr.write("Skipped a line that is not JSON.\n");
    }
  }
});
