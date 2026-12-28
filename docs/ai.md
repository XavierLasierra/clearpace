# AI apps

Ask an AI app such as Claude or ChatGPT about your training, and let it change or create plans for you. It uses ClearPace through [MCP](https://modelcontextprotocol.io), a standard way to give AI apps tools.

This is optional and off by default. It works on computers only, with Obsidian open.

> **Your data leaves your computer.** ClearPace sends nothing by itself, but whatever an AI app reads goes to the company behind that app. See [what is shared](#what-is-shared).

## Connect an app

1. In Obsidian, open **Settings → ClearPace** and turn on **Connect AI apps**.
2. Choose your **App** and select **Copy setup**. The text under it says where to paste it.
3. In the AI app, ask: "What does my training look like this week?"

What you copy holds a token that lets an app use ClearPace. Treat it like a password.

| App                           | Where the setup goes                                               |
| :---------------------------- | :----------------------------------------------------------------- |
| Claude Code                   | A terminal                                                         |
| Claude Desktop                | [The ClearPace extension](#claude-desktop)                         |
| ChatGPT desktop and Codex     | `.codex/config.toml` in your home folder                           |
| Gemini CLI                    | A terminal                                                         |
| Google Antigravity            | `.gemini/config/mcp_config.json` in your home folder               |
| VS Code with GitHub Copilot   | `.copilot/mcp-config.json` in your home folder                     |
| Grok Build (formerly Cursor)  | `.cursor/mcp.json` in your home folder                             |
| Other apps with MCP over HTTP | Wherever the app asks for an address and an `Authorization` header |

If the file already lists other servers, add only the `clearpace` part to it.

Claude Code, Claude Desktop and Antigravity have been tested with real conversations. Gemini CLI connects, and Codex and Copilot accept the setup, but no conversation has been tried in them. The other setups follow each app's documentation from December 2026 and have not been tested yet. If one does not work, please [open an issue](https://github.com/XavierLasierra/clearpace/issues).

The websites claude.ai and chatgpt.com, and their phone apps, cannot reach ClearPace, because it only answers apps on your own computer.

### Claude Desktop

1. Download `clearpace.mcpb` from the [latest release](https://github.com/XavierLasierra/clearpace/releases).
2. Drag it onto the Claude Desktop window and install it.
3. Paste the token you copied. Leave the address as it is, unless you changed the port in ClearPace.
4. Turn the extension on with its switch. Claude Desktop leaves it off after you enter the token.

Open Obsidian before Claude Desktop. If Claude Desktop started first, restart it.

## What you can ask

- "How did last week go against the plan?"
- "I can't run on Thursday. What should I do with that session?"
- "Make Tuesday's intervals 5 × 1 km."
- "Plan a half marathon on 20 June. I run 30 km a week, on four days."
- "Recalculate the rest of my plan."
- "Why is there a tempo run this week?"

The app works with the same plans, methods and [safety rules](plan-rules.md) as ClearPace, and has the same limits as the edit form: the goal race does not move, and a session you already ran stays as it is.

## How changes work

An app cannot write in one step. It first asks ClearPace for a preview, which lists each session before and after and any safety rule the change would break. A second step writes that preview. ClearPace tells the app to show you the preview and wait for your answer in between.

**That last part depends on the app.** ClearPace cannot check that it asked you, and in our tests an AI app sometimes went ahead without waiting. Keep your AI app's own approval turned on for `apply_change`, the only tool that writes. A preview works once, for 10 minutes, and only if the sessions have not changed since.

ClearPace shows a notice in Obsidian after every change. Notes that a recalculation replaces go to the trash, as usual.

To let apps read but never write, turn off **Let AI change plans**.

## What is shared

| Shared                                                                                        | Turn it off with         |
| :-------------------------------------------------------------------------------------------- | :----------------------- |
| Plans, sessions, workout steps, training paces and fitness score                              | **Connect AI apps**      |
| Completed runs: date and time, distance, pace, laps, and the alerts worked out from them      | **Share completed runs** |
| Heart rate: averages, maximums, targets, your resting and threshold values, and training load | **Share heart rate**     |

With completed runs off, a recalculation still starts from your recent weekly distance, so the new plan gives an idea of it.

Never shared: routes and GPS, original FIT and GPX files, the text of your notes, and any note that is not ClearPace's.

An AI app that can also open files on your computer, such as Claude Code, can read your vault without ClearPace. These switches do not limit that.

## Safety

- ClearPace answers only programs on your computer that have the token. Web pages are refused.
- The token stays in Obsidian's secret storage on this device, and so does the on or off choice. Syncing your vault does not turn it on elsewhere.
- **New token** disconnects every app until you copy the setup again.
- AI apps make mistakes. Check what they tell you, and see [Not medical advice](../README.md#not-medical-advice).

## Several vaults

Each open vault needs its own port. Change **Port** in one of them, then copy the setup again. In what you copy, change the name `clearpace` too, for example to `clearpace-club`.
