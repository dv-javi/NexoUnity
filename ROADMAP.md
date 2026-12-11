# Nexo Harness — Roadmap

## Phase Overview

| Phase | Name | Status |
|---|---|---|
| 01 | Foundation | IN PROGRESS |
| 02 | Universal Agent Runtime | PLANNED |
| 03 | Provider Adapter Layer | PLANNED |
| 04 | Intelligence & Routing | PLANNED |
| 05 | Context & Memory Engine | PLANNED |
| 06 | Extensions & MCP | PLANNED |
| 07 | Collaboration & Remote Gateway | PLANNED |
| 08 | Analytics & Polish | PLANNED |

---

## Phase 01 — Foundation `IN PROGRESS`

Core infrastructure that all subsequent phases build on.

**Deliverables:**
- [x] Tauri 2 + React 19 + TypeScript project scaffold
- [x] SQLite schema: providers, accounts, sessions, messages, tool executions, workspaces, memory, usage metrics, settings
- [x] Secure credential vault — macOS Keychain via `keyring` crate (`com.nexoenvironment.harness`)
- [x] PTY session management — create, write, resize, close with real-time event streaming
- [x] Provider auto-detection: Claude Code, OpenAI Codex CLI, Google Gemini CLI, Ollama, OmniRoute
- [x] HTTP health checks for local providers
- [x] System info + tool availability IPC commands
- [x] Onboarding wizard
- [x] Navigation shell: Home, Workspace, Accounts, Settings
- [x] Zustand state management + TanStack Query
- [x] Tailwind CSS + Radix UI component foundation
- [ ] Workspace CRUD (IPC commands + UI)
- [ ] Account management UI (connect / disconnect providers)
- [ ] SQLite-backed credential key enumeration

---

## Phase 02 — Universal Agent Runtime `PLANNED`

A unified abstraction that drives any provider type through a single session interface.

**Deliverables:**
- `AgentSession` Rust trait: `start`, `send`, `recv_stream`, `cancel`, `resume`
- PTY-backed sessions for CLI providers (Claude Code, Codex CLI, Gemini CLI)
- HTTP-backed sessions for API providers (Anthropic, OpenAI, Ollama, etc.)
- Session lifecycle commands: `create_session`, `send_message`, `cancel_session`, `get_session`
- Streamed token events: `session:token:{id}`, `session:done:{id}`, `session:error:{id}`
- `SessionStatus` state machine persisted to SQLite
- Token accounting (input/output/cache) written to `usage_metrics` on session close
- Multi-session support (concurrent sessions, per-workspace)

---

## Phase 03 — Provider Adapter Layer `PLANNED`

Full adapters for every provider in the capability matrix.

**Deliverables:**
- Adapters for all 16 providers:
  - CLI: Claude Code, OpenAI Codex CLI, Google Gemini CLI
  - Local HTTP: Ollama, OmniRoute, LM Studio
  - Gateway: OpenRouter
  - Direct API: Anthropic, OpenAI, Google Gemini, DeepSeek, Groq, Mistral, xAI, Cerebras, Hugging Face
- OAuth flow for browser-auth providers (Anthropic Claude Code account, Google)
- API key validation on credential entry
- Model discovery where provider supports it (`GET /models` or equivalent)
- Capability flags populated from real provider responses
- Provider configuration UI (endpoint overrides, model selection, auth status)

---

## Phase 04 — Intelligence & Routing `PLANNED`

Automated provider selection and multi-agent task coordination.

**Deliverables:**
- Intelligent router with pluggable scoring: cost, latency, context window, capability match
- Routing modes: `manual`, `auto`, `cost`, `latency` (stored in `settings` table)
- Agent Orchestrator: multi-agent workflows with role assignment (`AgentRole` enum)
- Task Scheduler: persistent task queue with priority, retries, dependency graph
- Task execution UI: task list, status, logs, retry controls
- Role-based agent assignment UI
- Handoff protocol between agents in a workflow

---

## Phase 05 — Context & Memory Engine `PLANNED`

Stateful context management across sessions and workspaces.

**Deliverables:**
- Context Engine: sliding window, summarization, selective retention strategies
- Token budget enforcement before each send (pre-send hook)
- Token Optimization Pipeline: trim, summarize via cheap model, deduplicate
- Memory CRUD: `memory_entries` table with FTS5 full-text search
- Cross-session memory retrieval for agent context injection
- Workspace-scoped memory isolation
- Context visualization panel (what's in the context window, token breakdown)
- Settings: `context_optimization` mode (`balanced` | `aggressive` | `off`)

---

## Phase 06 — Extensions & MCP `PLANNED`

Extend the platform without modifying core code.

**Deliverables:**
- MCP Manager: discover, start, stop, monitor MCP servers (stdio transport)
- MCP server configuration UI: add server, set env vars, view tool list
- Tool call routing from agent sessions to MCP servers
- MCP server health monitoring and auto-restart
- Extension Runtime: sandboxed extension execution (architecture TBD: WASM or subprocess)
- Extension manifest format and install flow
- Extension API: custom UI panels, additional tool definitions, provider adapters
- Extension marketplace stub (local install from path)

---

## Phase 07 — Collaboration & Remote Gateway `PLANNED`

Optional team features for shared credential and task access.

**Deliverables:**
- Remote Gateway server (separate binary / Docker image)
- mTLS between client and gateway
- Short-lived token issuance for gateway auth
- Team credential sharing (gateway holds secrets; never sent to clients in cleartext)
- Remote task submission and result streaming
- Gateway enable/disable toggle (`remote_gateway_enabled` setting)
- Self-hosted deployment guide

---

## Phase 08 — Analytics & Polish `PLANNED`

Usage visibility, cost tracking, and production-ready UX.

**Deliverables:**
- Analytics dashboard: token usage, estimated cost, provider breakdown, time range filter
- Cost projection based on usage trends
- Session history browser with search
- Export: session transcripts (Markdown, JSON)
- Keyboard shortcut system
- Command palette
- Full dark/light theme support
- Accessibility audit (WCAG AA target)
- macOS `.dmg` notarization and auto-update
- Performance: startup time target < 2 s, memory footprint target < 150 MB idle
