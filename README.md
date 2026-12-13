# Nexo Harness

**Universal AI Agent Orchestration Platform** — a native macOS desktop application for running, managing, and routing tasks across multiple AI coding agents and API providers from a single interface.

## Instalar (usuarios)

**En un paso**, desde Terminal:

```bash
curl -fsSL https://raw.githubusercontent.com/dv-javi/NexoUnity/main/install.sh | bash
```

El script ([`install.sh`](install.sh)) descarga la última versión para tu Mac, comprueba su SHA-256
con el `SHA256SUMS.txt` de la release, la instala en Aplicaciones y la abre. Así no aparece el aviso
de macOS para apps sin notarizar.

**O a mano:**

1. Descarga el `.dmg` de la [última release](https://github.com/dv-javi/NexoUnity/releases/latest):
   `aarch64` para Mac con Apple Silicon, `x64` para Mac Intel.
2. Arrastra **Nexo Unity** a Aplicaciones.
3. Si la primera vez macOS no la deja abrir: Ajustes del Sistema → Privacidad y seguridad →
   **Abrir igualmente** (la app aún no está notarizada por Apple; solo pasa una vez).

Cada usuario de macOS tiene sus propios datos (base de datos en su carpeta de soporte de la app)
y sus propias credenciales (Llavero). Las actualizaciones llegan solas: la app avisa al arrancar
y con un clic descarga, verifica la firma e instala la nueva versión.

## Publicar una versión (mantenedor)

1. Sube la versión en `src-tauri/tauri.conf.json` y `package.json` (p. ej. `0.1.2`).
2. Haz commit y crea el tag: `git tag v0.1.2 && git push origin main v0.1.2`.
3. GitHub Actions (`.github/workflows/release.yml`) compila Apple Silicon e Intel, firma las
   actualizaciones y publica la release con `latest.json`, que es lo que lee el actualizador.

Requiere el secreto del repo `TAURI_SIGNING_PRIVATE_KEY` (contenido de `.secrets/nexo-updater.key`;
la clave no tiene contraseña, así que `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` no hace falta). Guarda una copia de esa clave: sin ella no se
pueden firmar actualizaciones y los usuarios dejarían de recibirlas.

### Firma estable (para que macOS no vuelva a pedir la contraseña del Llavero)

Las releases se firman con un certificado propio y fijo (`Nexo Unity Self-Signed`), así macOS reconoce
la app por su certificado y no por la huella de cada versión: "Permitir siempre" se mantiene tras
cada actualización. El certificado está en `.secrets/` (no se sube). Secretos del repo:

- `NEXO_SIGNING_P12`: contenido de `.secrets/nexo-signing.p12.base64`
- `NEXO_SIGNING_P12_PASSWORD`: contenido de `.secrets/nexo-signing.password`

Sin ellos la release se firma ad hoc, como antes. Guarda una copia del certificado: si cambia,
macOS volverá a preguntar una vez.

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
