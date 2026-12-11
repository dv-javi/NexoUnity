# Nexo Harness — Architecture

## Overview

Nexo Harness is a Tauri 2 desktop application. The Rust backend owns all privileged operations (credentials, PTY, process spawning, network I/O) and exposes a typed IPC surface to the React frontend. No secrets or raw filesystem paths leave the Rust layer.

```
┌─────────────────────────────────────────────────────┐
│  React Frontend (WebView)                            │
│  Zustand stores · TanStack Query · Radix UI          │
│         │  invoke() / listen()                       │
├─────────────────────────────────────────────────────┤
│  Tauri IPC Bridge                                    │
│  (typed commands + event emitter)                    │
├─────────────────────────────────────────────────────┤
│  Rust Backend                                        │
│  commands/ · providers/ · runtime/                   │
│         │                                            │
│  ┌──────┴──────────────────────────────────────┐    │
│  │  Tokio async runtime                         │    │
│  │  SQLite (tauri-plugin-sql)                   │    │
│  │  macOS Keychain (keyring crate)              │    │
│  │  portable-pty                                │    │
│  │  reqwest HTTP client                         │    │
│  └──────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────┘
```

## Module Breakdown

### Core
- **Entry point:** `src-tauri/src/lib.rs` — builds the Tauri application, registers plugins and IPC handlers, spawns the async runtime initializer.
- **Database:** SQLite at `nexo_harness.db` in the Tauri app data directory. Migrations run at startup via `tauri-plugin-sql`. Schema defined in `migrations/001_initial.sql`.
- **Logging:** `tracing` + `tracing-subscriber` with `RUST_LOG` / `nexo_harness=info` default filter.

### Universal Agent Runtime _(planned)_
Abstraction layer that drives any registered provider through a uniform `AgentSession` interface: start, send message, receive streamed tokens, cancel, resume. Each provider adapter implements this trait. The runtime owns session lifecycle and routes events to the frontend via Tauri event emitter.

### Provider Adapter Layer
- **Implemented:** `providers/claude_code.rs`, `providers/ollama.rs`, `providers/openai_api.rs` — detection logic and capability declarations.
- **Detection** (`commands/providers.rs`): `detect_providers` probes `PATH` with `which` for CLI agents and returns a `DetectedProvider` struct per provider. `get_provider_status` performs an HTTP health check for local REST providers.
- **Planned:** Full adapters for all 16 providers in the capability matrix (see `PROVIDERS.md`).

### Auth Manager _(planned)_
Manages OAuth flows (browser redirect → callback interception via Tauri deep link), API key validation, and token refresh. Writes final credentials through the Secure Credential Vault. Surfaces `AuthStatus` changes to the frontend.

### Session Manager
- **Implemented:** SQLite schema (`sessions`, `messages`, `tool_executions` tables) and TypeScript types.
- **Planned:** Session CRUD commands, message streaming, session resume from stored context, token accounting written back to `usage_metrics`.

### Context Engine _(planned)_
Tracks active context window per session. Implements strategies: sliding window, summarization, selective retention. Reads/writes `memory_entries` with FTS5 full-text search. Exposes a context budget to the Token Optimization Pipeline.

### Token Optimization Pipeline _(planned)_
Pre-send hook that trims and compresses context to fit provider limits. Strategies: truncation, summarization via a cheap model, deduplication. Reports token deltas to the frontend.

### Extension Runtime _(planned)_
Loads user-installed extensions (sandboxed WASM or Node.js scripts, TBD). Extensions can add UI panels, custom tools, and provider adapters. Extensions run in a separate process or WASM sandbox; they communicate with the backend via a restricted IPC subset.

### MCP Manager _(planned)_
Discovers and manages Model Context Protocol servers. Each MCP server is a process with a stdio transport. The manager starts, monitors, and routes tool calls from agent sessions to the appropriate MCP server.

### Agent Orchestrator _(planned)_
Coordinates multi-agent workflows. Accepts a task graph, assigns agents with specific `AgentRole` values (architect, developer, reviewer, debugger, researcher, security, qa, devops, designer, documentation), manages handoffs and shared context.

### Intelligent Router _(planned)_
Selects the best provider for a given prompt based on pluggable scoring: latency, cost per token, context window size, required capabilities (tool use, vision, thinking). Routing mode is stored in `settings` table (`manual` | `auto` | `cost` | `latency`).

### Task Scheduler _(planned)_
Queues and executes tasks asynchronously. Supports priority, retries, and dependency ordering. Tasks are persisted so they survive app restarts.

### Workspace Manager
- **Implemented:** `workspaces` table, `Workspace` TypeScript type, `WorkspacePage` component.
- **Planned:** IPC commands for workspace CRUD, `workspace_sessions` join management, path validation, file tree integration.

### Permission Engine _(planned)_
Enforces per-session permission modes before tool calls are forwarded to agents. Four modes: Read Only, Ask Before Changes, Workspace Access, Custom. Blocks or prompts before any write/execute operation outside the declared scope.

### Secure Credential Vault
- **Implemented:** `commands/credentials.rs` — `store_credential`, `get_credential`, `delete_credential` via macOS Keychain under service ID `com.nexoenvironment.harness`. Key enumeration is tracked in SQLite because Keychain does not support enumeration.
- All secrets stay in the Rust layer; the frontend receives only success/error responses, never raw secret values.

### Telemetry _(planned)_
Local-only usage recording to `usage_metrics` table: provider, model, token counts, estimated cost. No data leaves the device unless the user explicitly enables the Remote Gateway. Opt-in flag in `settings` table (`telemetry_enabled`).

### Remote Gateway _(planned)_
Optional server-side relay for team credential sharing and remote task submission. Disabled by default (`remote_gateway_enabled = false`). When enabled, uses mTLS and short-lived tokens. Zero knowledge of agent outputs at the gateway layer.

## Directory Structure

```
src-tauri/
├── build.rs
├── Cargo.toml
├── Cargo.lock
├── tauri.conf.json
├── entitlements.plist
├── capabilities/
│   └── default.json          # Tauri permission declarations
├── icons/
├── migrations/
│   └── 001_initial.sql       # Full schema (v1)
└── src/
    ├── main.rs               # Binary entry point
    ├── lib.rs                # Tauri builder, plugin registration
    ├── commands/
    │   ├── mod.rs
    │   ├── credentials.rs    # Keychain CRUD
    │   ├── providers.rs      # Provider detection + health checks
    │   ├── pty.rs            # PTY lifecycle + data streaming
    │   └── system.rs         # OS info + tool availability
    ├── providers/
    │   ├── mod.rs            # ProviderCapabilities struct
    │   ├── claude_code.rs
    │   ├── ollama.rs
    │   └── openai_api.rs
    └── runtime/
        └── mod.rs            # Async runtime init hook

src/
├── main.tsx                  # React entry, QueryClientProvider
├── App.tsx                   # AppShell + PageRouter
├── types/
│   └── index.ts              # All shared TS types
├── lib/
│   ├── ipc.ts                # Typed invoke() wrappers
│   └── utils.ts              # cn() and helpers
├── stores/
│   ├── app.ts                # Navigation + onboarding state
│   └── providers.ts          # Detected providers + account state
├── pages/
│   ├── HomePage.tsx
│   ├── WorkspacePage.tsx
│   ├── AccountsPage.tsx
│   ├── SettingsPage.tsx
│   └── PlaceholderPage.tsx
├── components/
│   ├── layout/
│   │   └── Sidebar.tsx
│   └── onboarding/
│       └── OnboardingWizard.tsx
└── styles/
    └── globals.css
```

## IPC Contract

All commands are invoked via `@tauri-apps/api/core` `invoke()`. Typed wrappers live in `src/lib/ipc.ts`.

| Command | Args | Returns | Notes |
|---|---|---|---|
| `get_system_info` | — | `SystemInfo` | OS, arch, version, hostname |
| `check_tool` | `name: string` | `ToolStatus` | PATH lookup + version |
| `store_credential` | `key, value: string` | `{ success, error? }` | Writes to Keychain |
| `get_credential` | `key: string` | `{ value: string\|null, error? }` | Reads from Keychain |
| `delete_credential` | `key: string` | `{ success, error? }` | Removes from Keychain |
| `list_credential_keys` | — | `string[]` | Returns keys tracked in SQLite |
| `detect_providers` | — | `DetectedProvider[]` | PATH probes for CLI agents |
| `get_provider_status` | `providerId: string` | `ProviderStatus` | HTTP health check |
| `create_pty_session` | `shell?, cwd?, rows, cols` | `{ id: string }` | Spawns PTY + reader thread |
| `write_pty` | `sessionId, data: string` | `{ success, error? }` | Writes bytes to PTY stdin |
| `resize_pty` | `sessionId, rows, cols` | `{ success, error? }` | SIGWINCH equivalent |
| `close_pty` | `sessionId: string` | `{ success, error? }` | Drops PTY handle |

### PTY Events (Tauri event emitter)

| Event | Payload | Description |
|---|---|---|
| `pty:data:{sessionId}` | `string` | Raw terminal output chunk |
| `pty:exit:{sessionId}` | `()` | Child process exited |

## Data Flow

**Credential storage:**
Frontend calls `ipc.credentials.store(key, value)` → Rust `store_credential` → `keyring::Entry::set_password` → macOS Keychain. The secret never returns to the frontend.

**Provider detection:**
`AccountsPage` / `OnboardingWizard` → `ipc.providers.detect()` → Rust walks `PATH` with `which` for each known CLI binary → returns `DetectedProvider[]` → stored in `useProvidersStore`.

**PTY session:**
Frontend requests `ipc.pty.create(opts)` → Rust opens a `portable-pty` pair, spawns the shell, starts a reader thread that emits `pty:data:{id}` events → frontend terminal component listens and renders output. `ipc.pty.write` sends keystrokes; `ipc.pty.resize` sends resize signals.

**Database access:**
All SQL runs in the frontend via `@tauri-apps/plugin-sql` (tauri-plugin-sql exposes `execute` and `select` to the WebView under the declared SQL capabilities). Rust does not currently issue SQL directly; it uses the plugin's migration mechanism at startup.

**Settings:**
Persisted in two places: lightweight UI state (sidebar collapse, active section) in `localStorage` via Zustand `persist` middleware; application settings (routing mode, theme, feature flags) in the SQLite `settings` table.
