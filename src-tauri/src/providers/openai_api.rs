/// OpenAI-compatible API adapter
/// Covers: OpenAI API, OpenRouter, custom endpoints
/// Ref: https://platform.openai.com/docs/api-reference
use super::ProviderCapabilities;

pub fn capabilities() -> ProviderCapabilities {
    ProviderCapabilities {
        streaming: true,
        tool_use: true,
        file_attachments: true,
        context_management: false,
        session_resume: false,
        model_discovery: true,
        usage_reporting: true,
        cancellation: true,
        vision: true,
        thinking: false, // only on o-series with reasoning_effort
    }
}
