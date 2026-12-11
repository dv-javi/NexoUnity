/// Ollama provider adapter
/// Uses the Ollama local REST API: http://localhost:11434
/// Ref: https://github.com/ollama/ollama/blob/main/docs/api.md
use super::ProviderCapabilities;
#[allow(unused_imports)]
use serde::Deserialize;

pub const DEFAULT_ENDPOINT: &str = "http://localhost:11434";

pub fn capabilities() -> ProviderCapabilities {
    ProviderCapabilities {
        streaming: true,
        tool_use: true, // supported on models that implement it
        file_attachments: false,
        context_management: false,
        session_resume: false,
        model_discovery: true,
        usage_reporting: true,
        cancellation: true,
        vision: true, // depends on model
        thinking: false,
    }
}

#[derive(Debug, Deserialize)]
pub struct OllamaModel {
    pub name: String,
    pub size: u64,
    pub digest: String,
    pub modified_at: String,
}

#[derive(Debug, Deserialize)]
pub struct OllamaTagsResponse {
    pub models: Vec<OllamaModel>,
}

pub async fn list_models(endpoint: &str) -> Result<Vec<OllamaModel>, String> {
    let url = format!("{endpoint}/api/tags");
    let resp = reqwest::get(&url).await.map_err(|e| e.to_string())?;
    let tags: OllamaTagsResponse = resp.json().await.map_err(|e| e.to_string())?;
    Ok(tags.models)
}
