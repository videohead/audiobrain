# Agent Chat Sidebar

AudioBrain includes an AI-powered agent sidebar that can read and modify
the instrument graph through natural language. Click the **Agent** button
in the top-right toolbar to open it.

## Architecture

The agent runs **entirely in the browser**. There is no server-side Node
process — AudioBrain's production container is nginx-only.

```
Browser                            Docker (nginx)                  Host
┌──────────────┐    fetch()    ┌──────────────────┐    proxy    ┌──────────┐
│ ChatPanel    │ ──────────→   │ /api/llm/v1/*    │ ────────→  │ LiteLLM  │
│  ↕ agentLoop │               │ deploy/nginx.conf│            │ :4200    │
│  ↕ tools.ts  │               └──────────────────┘            └──────────┘
│  ↕ store     │  (SSE stream returned to browser)
└──────────────┘
```

1. The user types a message in `ChatPanel`.
2. `agentLoop.ts` sends the conversation (with tool definitions) to the
   OpenAI-compatible `/chat/completions` endpoint, streaming via SSE.
3. When the LLM returns `tool_calls`, the loop executes them locally
   against the Zustand `projectStore` using `tools.ts`.
4. Tool results are appended to the conversation and the loop continues
   (up to 8 steps per user message).
5. The final assistant response streams back to the chat UI.

## Available tools

| Tool | Description |
|------|-------------|
| `GetProject` | Read the current project: nodes, edges, params, selection |
| `ListOperators` | List all available node types with ports and params |
| `ListPresets` | List built-in and library presets |
| `AddNode` | Add a node of a given operator kind |
| `RemoveNode` | Remove a node and its edges |
| `SetParameter` | Set a parameter value on a node |
| `Connect` | Connect two ports |
| `Disconnect` | Remove an edge |
| `SelectNode` | Select or deselect a node in the UI |
| `RenameNode` | Rename a node |
| `DuplicateNode` | Duplicate a node with its parameters |
| `SetTitle` | Change the project title |
| `LoadPreset` | Load a preset (replaces the current project) |
| `Undo` | Undo the last change |
| `Redo` | Redo the last undone change |

## Configuration

### Build-time environment variables

These are injected into the JS bundle at build time via `vite.config.ts`
`define`. They serve as defaults; the user can override them in-browser
via the sidebar settings panel.

| Variable | Default | Purpose |
|----------|---------|---------|
| `LLM_BASE_URL` | _(empty; Traefik build uses `/api/llm/v1`)_ | OpenAI-compatible API base URL |
| `LLM_API_KEY` | _(empty)_ | Bearer token for the LLM endpoint |
| `LLM_MODEL` | _(empty)_ | Default model identifier |

For the Traefik deployment, set these in `.env` before building, or pass
them as `docker compose build` arguments. The default shared-control
deployment does not configure an LLM proxy or build-time defaults: configure
an accessible endpoint in the browser settings. API keys injected at build
time are visible to anyone who can download the browser bundle.

The `compose.traefik.yaml` defaults `LLM_BASE_URL` to `/api/llm/v1` when unset,
which routes through the nginx reverse proxy to LiteLLM on port 4200.

### In-browser settings

The settings panel (⚙ icon in the sidebar header) lets users override:
- **Server URL** — any OpenAI-compatible endpoint
- **API key** — authentication token
- **Model** — model identifier (with "Load models" to discover available ones)

Browser settings are stored in `localStorage` under `audiobrain.llm.v1`
and take precedence over build-time defaults.

### nginx proxy

`deploy/nginx.conf` includes a reverse proxy block:

```nginx
location /api/llm/ {
    proxy_pass http://host.docker.internal:4200/;
    proxy_buffering off;
    proxy_read_timeout 120s;
    # ... SSE streaming headers
}
```

This forwards browser requests at `/api/llm/v1/chat/completions` to the
LiteLLM proxy running on the host at port 4200. The `extra_hosts` entry
in `compose.traefik.yaml` maps `host.docker.internal` to the host gateway.

## Source files

```
src/agent/
  types.ts          – Shared TypeScript types (ChatMessage, AgentEvent, etc.)
  agentLoop.ts      – Client-side agentic loop with SSE streaming
  tools.ts          – Tool definitions and executor (15 tools)
  systemPrompt.ts   – System prompt for the Audio Brain persona
  llmSettings.ts    – localStorage persistence and build-time default merging

src/components/
  ChatPanel.tsx     – Chat UI: messages, suggestions, input, abort
  LlmSettingsPanel.tsx – LLM endpoint settings form with model discovery
```

## Adding new tools

1. Add the tool definition to the `toolDefinitions` array in `tools.ts`.
2. Add a case to the `executeTool` switch statement.
3. If the tool uses a new store method, add it to the `ProjectStoreState`
   interface and implement it in `projectStore.ts`.
4. Update the system prompt in `systemPrompt.ts` if the agent should
   know when to use the new tool.
