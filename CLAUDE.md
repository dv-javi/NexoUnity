# CLAUDE.md — Nexo Harness

Instructions for Claude Code when working in this repository.

## Project

**Nexo Harness** — Universal AI Agent Orchestration Platform.
Native macOS desktop app. Tauri 2 (Rust backend) + React 19 (TypeScript frontend).
App bundle ID: `com.nexoenvironment.harness`. macOS 13.0 minimum.

## Tech Stack

| Concern | Technology |
|---|---|
| Desktop | Tauri 2 |
| UI | React 19 + TypeScript 5 |
| Styling | Tailwind CSS 3 + Radix UI |
| State | Zustand 5 + TanStack Query 5 |
| Animation | Motion (Framer Motion v12) |
| Icons | Lucide React |
| Backend | Rust 1.80 + Tokio |
| Database | SQLite (tauri-plugin-sql) |
| Credentials | macOS Keychain (keyring crate, apple-native) |
| PTY | portable-pty |
| HTTP | reqwest 0.12 |
| Package manager | pnpm |

## Commands

```bash
pnpm tauri dev        # dev build (Vite + Rust hot-reload)
pnpm tauri build      # production .app + .dmg
pnpm test             # Vitest unit tests
pnpm test:e2e         # Playwright e2e
pnpm typecheck        # tsc --noEmit
pnpm lint             # ESLint
```

## Import Alias

`@/` maps to `src/`. Use it for all internal imports.

```typescript
// correct
import { ipc } from "@/lib/ipc";
import type { Session } from "@/types";

// wrong
import { ipc } from "../../lib/ipc";
```

## Key Conventions

### TypeScript / React
- All shared types live in `src/types/index.ts`. Add there, not inline.
- IPC calls go through `src/lib/ipc.ts`. Do not call `invoke()` directly in components.
- Zustand stores are in `src/stores/`. One file per domain. Use the `persist` middleware only for state that must survive reloads.
- TanStack Query for all async data fetching. Keep query keys consistent: `["providers", "detected"]`, `["sessions", sessionId]`, etc.
- Components use Radix UI primitives. Do not reach for a new UI library — use what is already installed.
- Tailwind only. No CSS modules, no inline `style=` props except for dynamic values Tailwind cannot express.
- `cn()` from `@/lib/utils` for conditional class composition.

### Rust
- All Tauri commands go in `src-tauri/src/commands/`. One file per domain.
- Register new commands in the `invoke_handler!` macro in `src-tauri/src/lib.rs`.
- Error handling: use `anyhow::Result` for internal functions; command handlers return structured types (not `Result<_, String>` unless the error message is user-facing).
- Never log credential values. Tracing level `info` for commands, `debug` for internals.
- New providers go in `src-tauri/src/providers/`. Declare capabilities in `ProviderCapabilities` struct.
- SQL migrations go in `src-tauri/migrations/`. Increment the version integer in `lib.rs`.

### Database
- SQLite only. All schema changes are additive (no DROP TABLE, no column removal) unless explicitly needed.
- Run SQL from the frontend via `@tauri-apps/plugin-sql`. Rust uses the migration-only path.
- Primary keys are UUID v4 strings. Timestamps are ISO 8601 strings (`datetime('now')` in SQLite).

### Credentials
- Never store secrets in Zustand, `localStorage`, or any JS variable beyond the immediate call site.
- Always use `ipc.credentials.*` wrappers. Never call `invoke("store_credential", ...)` directly.

## File Map

```
src/types/index.ts        — all TS types (extend here)
src/lib/ipc.ts            — all Tauri invoke() wrappers
src/lib/utils.ts          — cn() and helpers
src/stores/app.ts         — navigation + onboarding
src/stores/providers.ts   — provider + account state
src-tauri/src/lib.rs      — Tauri builder, plugin reg, invoke_handler
src-tauri/src/commands/   — IPC command handlers
src-tauri/src/providers/  — provider detection + capabilities
src-tauri/migrations/     — SQLite migration files
```

## What Not To Do

- Do not add new npm dependencies without checking if Radix UI, Lucide, or existing deps already cover the need.
- Do not add new Cargo dependencies for functionality already provided by `tokio`, `reqwest`, `serde`, `anyhow`, or `keyring`.
- Do not expose raw secret values in IPC responses or Tauri events.
- Do not modify `src-tauri/capabilities/default.json` to add broad permissions (e.g., `fs:allow-read-file` with no scope). Scope filesystem permissions to specific paths.
- Do not add new navigation sections without adding a corresponding `NavSection` type in `src/types/index.ts` and a case in `App.tsx`'s `PageRouter`.
