# Nexo Harness — Provider Reference

## Provider Types

| Type | Description |
|---|---|
| `cli` | Local CLI agent spawned in a PTY session |
| `api` | Direct REST/streaming API call from Rust backend |
| `local` | Local HTTP server (no auth, LAN only) |
| `gateway` | Proxy or aggregation layer (local or remote) |

## Capability Matrix

| Provider | Type | Stream | Tool Use | File Attach | Context Mgmt | Session Resume | Model Discovery | Usage Report | Cancel | Vision | Thinking |
|---|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Claude Code | cli | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| OpenAI Codex CLI | cli | ✓ | ✓ | — | — | — | — | — | ✓ | — | — |
| Google Gemini CLI | cli | ✓ | ✓ | ✓ | — | — | — | — | ✓ | ✓ | — |
| Ollama | local | ✓ | ✓ | — | — | — | ✓ | — | ✓ | ✓ | — |
| OmniRoute | gateway | ✓ | ✓ | — | — | — | — | — | ✓ | — | — |
| OpenRouter | gateway | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | ✓ | — |
| Anthropic API | api | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | ✓ |
| OpenAI API | api | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| Google Gemini API | api | ✓ | ✓ | ✓ | — | — | ✓ | ✓ | ✓ | ✓ | — |
| DeepSeek | api | ✓ | ✓ | — | — | — | — | ✓ | ✓ | — | ✓ |
| Groq | api | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | — | — |
| Mistral | api | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | ✓ | — |
| xAI (Grok) | api | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | ✓ | — |
| Cerebras | api | ✓ | — | — | — | — | ✓ | ✓ | ✓ | — | — |
| Hugging Face | api | ✓ | — | — | — | — | ✓ | — | ✓ | — | — |
| LM Studio | local | ✓ | ✓ | — | — | — | ✓ | — | ✓ | — | — |

**Key:** ✓ = supported, — = not supported or not applicable.

Capabilities reflect what the underlying provider protocol offers. Whether Nexo Harness exposes them in the UI depends on implementation phase (see below).

## Auth Methods Per Provider

| Provider | Auth Method | Credential Storage |
|---|---|---|
| Claude Code | Browser OAuth (Anthropic) | `~/.claude` managed by Claude Code; no key stored in Nexo |
| OpenAI Codex CLI | API key | Keychain via `OPENAI_API_KEY` |
| Google Gemini CLI | Google OAuth | Managed by `gcloud` / Gemini CLI; no key stored in Nexo |
| Ollama | None | No auth — LAN-local only |
| OmniRoute | None | No auth — LAN-local only |
| OpenRouter | API key | Keychain (`openrouter.api_key`) |
| Anthropic API | API key | Keychain (`anthropic.api_key`) |
| OpenAI API | API key + optional org | Keychain (`openai.api_key`, `openai.org_id`) |
| Google Gemini API | API key or service account | Keychain (`google.gemini_api_key`) |
| DeepSeek | API key | Keychain (`deepseek.api_key`) |
| Groq | API key | Keychain (`groq.api_key`) |
| Mistral | API key | Keychain (`mistral.api_key`) |
| xAI (Grok) | API key | Keychain (`xai.api_key`) |
| Cerebras | API key | Keychain (`cerebras.api_key`) |
| Hugging Face | User access token | Keychain (`huggingface.token`) |
| LM Studio | None | No auth — LAN-local only |

All secrets are written and read exclusively through the Rust `credentials` command layer. The frontend never holds a raw secret value.

## Implementation Status

### Implemented (Phase 01)

| Provider | Detection | Health Check | Auth Flow | Session Execution |
|---|:---:|:---:|:---:|:---:|
| Claude Code | ✓ | — | — | — |
| OpenAI Codex CLI | ✓ | — | — | — |
| Google Gemini CLI | ✓ | — | — | — |
| Ollama | ✓ | ✓ | — | — |
| OmniRoute | ✓ | ✓ | — | — |
| All API providers | — | — | — | — |
| OpenRouter | — | — | — | — |
| LM Studio | — | — | — | — |

Detection for CLI providers uses `which <binary>` via `std::process::Command`. Health checks for local HTTP providers (`ollama`, `omni-route`) send a GET request and measure latency.

### Planned (Phase 02–03)

- Full session execution for all provider types (PTY-driven for CLI agents, Rust HTTP client for API providers)
- OAuth flow interception for browser-auth providers
- API key validation on input
- Model discovery where the provider API supports listing models
- Token usage extraction from response payloads

## Provider Details

### Claude Code
- Binary: `claude`
- Config: `~/.claude/`
- Notes: Full agentic mode with tool use, file edits, bash execution. Context managed internally by Claude Code. Resumable sessions via `--resume` flag.

### OpenAI Codex CLI
- Binary: `codex`
- Config: Reads `OPENAI_API_KEY` from environment
- Notes: Approval modes (`--approval-mode`) map to Nexo's permission modes.

### Google Gemini CLI
- Binary: `gemini`
- Config: Managed by Google auth tooling
- Notes: Requires `gcloud` or Gemini CLI auth; Nexo will trigger the auth flow on first use.

### Ollama
- Binary: `ollama`
- API: `http://localhost:11434` (OpenAI-compatible)
- Notes: Models must be pulled before use. `GET /api/tags` for model discovery.

### OmniRoute
- API: `http://localhost:20128`
- Notes: Local provider aggregation gateway. Auth passthrough per upstream provider.

### OpenRouter
- API: `https://openrouter.ai/api/v1` (OpenAI-compatible)
- Notes: Access to 100+ models. Model discovery via `GET /api/v1/models`. Credit-based billing.

### Anthropic API
- API: `https://api.anthropic.com/v1`
- Notes: Extended thinking (claude-3-7-sonnet+), vision, tool use, streaming SSE.

### OpenAI API
- API: `https://api.openai.com/v1`
- Notes: Assistants API for session resume. Responses API for streaming.

### Google Gemini API
- API: `https://generativelanguage.googleapis.com/v1beta`
- Notes: Long context (1M tokens on Gemini 1.5 Pro+), multimodal.

### DeepSeek
- API: `https://api.deepseek.com/v1` (OpenAI-compatible)
- Notes: DeepSeek-R1 supports extended reasoning (`thinking` capability).

### Groq
- API: `https://api.groq.com/openai/v1` (OpenAI-compatible)
- Notes: Optimized for inference speed (LPU hardware). Low latency, high throughput.

### Mistral
- API: `https://api.mistral.ai/v1`
- Notes: European-based. Function calling, vision on Pixtral models.

### xAI (Grok)
- API: `https://api.x.ai/v1` (OpenAI-compatible)
- Notes: Real-time web access on select models.

### Cerebras
- API: `https://api.cerebras.ai/v1` (OpenAI-compatible)
- Notes: Wafer-scale chip, extremely fast inference. No tool use currently.

### Hugging Face
- API: `https://api-inference.huggingface.co`
- Notes: Access to open-weight models. Rate limited on free tier. No structured tool use.

### LM Studio
- API: `http://localhost:1234/v1` (OpenAI-compatible)
- Notes: GUI-managed model loading. Model discovery via `GET /v1/models`.
