# Nexo Harness — Security

## Threat Model

Nexo Harness is a single-user native desktop application. The primary threats are:

1. **Credential exfiltration** — API keys and OAuth tokens must not leave the device except to their intended provider endpoint.
2. **Arbitrary code execution via agent tool use** — agents must not execute outside their declared workspace without user confirmation.
3. **Malicious extensions** — untrusted code loaded at runtime must not access credentials or system resources.
4. **XSS in the WebView** — React frontend must not be able to invoke privileged Rust commands without going through the typed IPC surface.

---

## Credential Storage

All secrets are stored exclusively in the **macOS Keychain** under service ID `com.nexoenvironment.harness`.

**Rules:**
- Rust backend writes and reads credentials via the `keyring` crate (`apple-native` feature). No other path exists.
- The frontend calls `ipc.credentials.store(key, value)` and `ipc.credentials.get(key)`. The `get` response returns `{ value: string | null }` only in Rust command responses — the value is used immediately and never stored in Zustand state or `localStorage`.
- Key enumeration is tracked in SQLite (`settings` / a future dedicated table) because macOS Keychain does not support listing entries by service.
- Credentials are never logged (tracing is scoped to `nexo_harness=info`; credential commands do not log values).
- On provider disconnect, `delete_credential` removes the entry from Keychain.

**What is stored per provider:**

| Provider | Keychain key | Contents |
|---|---|---|
| Anthropic API | `anthropic.api_key` | API key |
| OpenAI API | `openai.api_key` | API key |
| OpenAI API (org) | `openai.org_id` | Organization ID |
| Google Gemini API | `google.gemini_api_key` | API key |
| OpenRouter | `openrouter.api_key` | API key |
| DeepSeek | `deepseek.api_key` | API key |
| Groq | `groq.api_key` | API key |
| Mistral | `mistral.api_key` | API key |
| xAI | `xai.api_key` | API key |
| Cerebras | `cerebras.api_key` | API key |
| Hugging Face | `huggingface.token` | User access token |

CLI providers (Claude Code, Gemini CLI, Codex CLI) manage their own auth; Nexo does not store their credentials.

---

## Permission Modes

Before any agent tool call that modifies the filesystem or executes a command, the Permission Engine (Phase 04) will enforce one of these modes:

| Mode | Description |
|---|---|
| **Read Only** | Agent may read files and run queries. No writes, no shell commands. |
| **Ask Before Changes** | Any write or execute operation triggers a confirmation dialog. Default for new sessions. |
| **Workspace Access** | Agent may freely read/write within the declared `workspace_path`. Operations outside require confirmation. |
| **Custom** | User-defined allow/deny list of path patterns and tool names. |

The mode is set per-session and stored in the `sessions` table. It cannot be changed by the agent itself — only by the user through the UI.

**What is explicitly forbidden regardless of mode:**
- Reading files outside the workspace that contain known credential patterns (`.env`, `*.pem`, `id_rsa`, etc.)
- Executing network calls to exfiltrate data
- Modifying Nexo Harness's own application data directory
- Accessing other users' home directories

---

## Content Security Policy

Defined in `src-tauri/tauri.conf.json`:

```
default-src 'self';
connect-src ipc: http://ipc.localhost;
img-src 'self' data: asset: http://asset.localhost;
style-src 'self' 'unsafe-inline';
script-src 'self' 'unsafe-inline'
```

**Notes:**
- `connect-src` restricts network calls from the WebView to Tauri IPC only. All outbound HTTP to AI providers is made from the Rust backend, not the WebView.
- `'unsafe-inline'` for scripts is required by Vite's current output format. This will be tightened when build tooling supports hashed inline scripts.
- External URLs (provider endpoints) are never reachable directly from the frontend.

---

## Tauri Capabilities

Declared in `src-tauri/capabilities/default.json`. Only `macOS` platform is currently enabled.

Allowed permissions are scoped to the minimum needed:
- `fs`: read/write text files, read directories, mkdir, exists check, remove, rename, copy. No recursive glob by default.
- `shell`: execute and open. Used for `which` probes and opening URLs. No arbitrary shell passthrough from the frontend.
- `sql`: execute, select, load, close. Scoped to the app SQLite database only.
- `dialog`, `notification`, `os`, `process`: standard defaults.

---

## IPC Security

- All Tauri commands are strongly typed. The frontend cannot call undeclared commands.
- Credential commands (`store_credential`, `get_credential`, `delete_credential`) are the only path to Keychain. They are not callable from extensions (extensions will use a restricted IPC subset in Phase 06).
- PTY sessions emit raw terminal data via Tauri events scoped to `pty:data:{sessionId}`. Each session ID is a UUID v4 generated on creation; event names are not guessable.

---

## Extension Security _(planned, Phase 06)_

- Extensions run in a sandboxed environment (WASM or subprocess with restricted permissions).
- Extensions cannot access the Keychain or the credential IPC commands.
- Extensions must declare required permissions in a manifest; the user approves on install.
- Extensions cannot modify session permission modes.

---

## Remote Gateway Security _(planned, Phase 07)_

- Disabled by default (`remote_gateway_enabled = false` in `settings`).
- Communication uses mTLS; both client and server present certificates.
- Short-lived tokens are issued per session; long-lived credentials never traverse the network.
- The gateway operates as a relay only: it forwards requests and streams responses. It does not store conversation content.

---

## Reporting a Vulnerability

This is a private pre-release project. Report security issues directly to the project maintainer. Do not open public GitHub issues for security vulnerabilities.
