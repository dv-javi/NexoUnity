pub mod claude_code;
pub mod ollama;
pub mod openai_api;

use serde::{Deserialize, Serialize};

/// Capability matrix for providers — real capabilities only, no assumptions
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProviderCapabilities {
    pub streaming: bool,
    pub tool_use: bool,
    pub file_attachments: bool,
    pub context_management: bool,
    pub session_resume: bool,
    pub model_discovery: bool,
    pub usage_reporting: bool,
    pub cancellation: bool,
    pub vision: bool,
    pub thinking: bool,
}

impl Default for ProviderCapabilities {
    fn default() -> Self {
        Self {
            streaming: false,
            tool_use: false,
            file_attachments: false,
            context_management: false,
            session_resume: false,
            model_discovery: false,
            usage_reporting: false,
            cancellation: false,
            vision: false,
            thinking: false,
        }
    }
}
