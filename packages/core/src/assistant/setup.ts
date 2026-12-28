import type { MessageKey } from "../i18n/translator";

/** The server's name in every AI app's own list. */
const NAME = "clearpace";

export interface AiConnection {
  /** Such as "http://127.0.0.1:21097/mcp". */
  readonly url: string;
  readonly token: string;
}

/** An AI app and the text that connects it, in the format its documentation gives. */
export interface AiApp {
  readonly id: string;
  readonly name: MessageKey;
  /** Where the runner puts the copied text. */
  readonly where: MessageKey;
  readonly setup: (connection: AiConnection) => string;
}

const bearer = (token: string) => `Bearer ${token}`;
const json = (server: Record<string, unknown>) =>
  JSON.stringify({ mcpServers: { [NAME]: server } }, null, 2);

export const AI_APPS = [
  {
    id: "claude-code",
    name: "ai.app.claude-code",
    where: "ai.where.terminal",
    setup: ({ url, token }) =>
      `claude mcp add --transport http --scope user ${NAME} ${url} --header "Authorization: ${bearer(token)}"`,
  },
  {
    id: "claude-desktop",
    name: "ai.app.claude-desktop",
    where: "ai.where.claude-desktop",
    setup: ({ token }) => token,
  },
  {
    id: "codex",
    name: "ai.app.codex",
    where: "ai.where.codex",
    setup: ({ url, token }) =>
      `[mcp_servers.${NAME}]\nurl = "${url}"\nhttp_headers = { "Authorization" = "${bearer(token)}" }\n`,
  },
  {
    id: "gemini-cli",
    name: "ai.app.gemini-cli",
    where: "ai.where.terminal",
    setup: ({ url, token }) =>
      `gemini mcp add --scope user --transport http --header "Authorization: ${bearer(token)}" ${NAME} ${url}`,
  },
  {
    id: "antigravity",
    name: "ai.app.antigravity",
    where: "ai.where.antigravity",
    setup: ({ url, token }) => json({ serverUrl: url, headers: { Authorization: bearer(token) } }),
  },
  {
    id: "vscode",
    name: "ai.app.vscode",
    where: "ai.where.vscode",
    setup: ({ url, token }) =>
      json({ type: "http", url, headers: { Authorization: bearer(token) }, tools: ["*"] }),
  },
  {
    id: "grok-build",
    name: "ai.app.grok-build",
    where: "ai.where.grok-build",
    setup: ({ url, token }) => json({ url, headers: { Authorization: bearer(token) } }),
  },
  {
    id: "other",
    name: "ai.app.other",
    where: "ai.where.other",
    setup: ({ url, token }) => `${url}\nAuthorization: ${bearer(token)}\n`,
  },
] as const satisfies readonly AiApp[];
