# Nexo Harness

**Universal AI Agent Orchestration Platform** — a native macOS desktop application for running, managing, and routing tasks across multiple AI coding agents and API providers from a single interface.

## Tech Stack

| Layer | Technology |
|---|---|
| Desktop shell | Tauri 2 (macOS, min 13.0) |
| UI | React 19 + TypeScript 5 |
| Styling | Tailwind CSS 3 + Radix UI primitives |
| State | Zustand 5 + TanStack Query 5 |
| Animation | Motion (Framer Motion v12) |
| Backend | Rust 1.80 (Tokio async runtime) |
| Database | SQLite via tauri-plugin-sql (WAL mode) |
| Credentials | macOS Keychain via `keyring` crate |
| PTY | `portable-pty` for in-app terminal sessions |
| Build | Vite 6 + pnpm workspaces |

## Quick Start

**Prerequisites:** Rust 1.80+, Node.js 20+, pnpm 9+, Xcode Command Line Tools.

```bash
# Install frontend dependencies
pnpm install

# Start development (launches Vite + Rust hot-reload)
pnpm tauri dev

# Production build (outputs .app + .dmg)
pnpm tauri build
```

Additional commands:

```bash
pnpm test          # Vitest unit tests
pnpm test:e2e      # Playwright end-to-end tests
pnpm typecheck     # tsc --noEmit
pnpm lint          # ESLint
```

## Features

### Implemented (Phase 01)
- Onboarding wizard with provider detection
- Auto-detection of installed CLI agents: Claude Code, OpenAI Codex CLI, Google Gemini CLI, Ollama, OmniRoute
- Secure credential storage via macOS Keychain (`com.nexoenvironment.harness` service)
- PTY session management — create, write, resize, close terminal sessions with real-time streaming
- HTTP health checks for local providers (Ollama at `:11434`, OmniRoute at `:20128`)
- SQLite schema: providers, accounts, sessions, messages, tool executions, workspaces, memory, usage metrics
- Full-text search over memory entries via SQLite FTS5
- Navigation shell: Home, Workspace, Accounts, Settings, and placeholder sections for planned features
- System info + tool availability checks over Tauri IPC

### Planned
- Universal agent session execution (all provider types)
- Multi-agent orchestration with configurable roles
- Intelligent routing (cost/latency/capability aware)
- Context engine with token optimization
- MCP server management
- Extension runtime
- Remote gateway for team sharing
- Usage analytics and cost dashboard

## Phase Status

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

## Project Structure

```
NexoHarness/
├── src/                    # React frontend
│   ├── components/         # UI components
│   ├── pages/              # Page-level components
│   ├── stores/             # Zustand stores
│   ├── lib/                # Utilities and IPC wrappers
│   └── types/              # Shared TypeScript types
└── src-tauri/              # Rust backend
    ├── src/
    │   ├── commands/       # Tauri IPC command handlers
    │   ├── providers/      # Provider detection and capabilities
    │   └── runtime/        # App runtime initialization
    ├── migrations/         # SQLite migrations
    └── capabilities/       # Tauri permission declarations
```
