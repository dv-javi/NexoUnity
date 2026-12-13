import { Key, Globe, Terminal, Server } from "lucide-react";

// ── Provider organization definitions ─────────────────────────────────────

export type ProviderCategory = "cloud" | "local" | "gateway" | "api";

export interface ProviderOrg {
  id: string;
  organization: string;
  displayName: string;
  category: ProviderCategory;
  connections: ConnectionDef[];
}

export interface ConnectionDef {
  id: string;
  label: string;
  type: "oauth" | "api_key" | "cli" | "local";
  icon: React.ReactNode;
  instructions: string;
  /** API-key connection whose key can also be issued by signing in (OAuth). */
  signIn?: boolean;
  /** Provider console page where the user signs in and creates a key. */
  keysUrl?: string;
}

export const PROVIDER_ORGS: ProviderOrg[] = [
  {
    id: "anthropic", organization: "Anthropic", displayName: "Anthropic", category: "cloud",
    connections: [
      { id: "claude-code",   label: "Cuenta de Claude", type: "oauth", icon: <Terminal size={11} />, instructions: "npm install -g @anthropic-ai/claude-code" },
      { id: "anthropic-api", label: "Anthropic API", type: "api_key", icon: <Key size={11} />,      keysUrl: "https://console.anthropic.com/settings/keys", instructions: "Get key at console.anthropic.com" },
    ],
  },
  {
    id: "openai", organization: "OpenAI", displayName: "OpenAI", category: "cloud",
    connections: [
      { id: "codex", label: "Cuenta de ChatGPT", type: "oauth", icon: <Terminal size={11} />, instructions: "npm install -g @openai/codex" },
      { id: "openai-api", label: "OpenAI API", type: "api_key", icon: <Key size={11} />, keysUrl: "https://platform.openai.com/api-keys", instructions: "Get key at platform.openai.com" },
    ],
  },
  {
    id: "google", organization: "Google", displayName: "Google", category: "cloud",
    connections: [
      // No "Cuenta de Google": Gemini CLI no longer accepts personal Google sign-in
      // ("This client is no longer supported for Gemini Code Assist for individuals").
      { id: "gemini-api", label: "Gemini API", type: "api_key", icon: <Key size={11} />, keysUrl: "https://aistudio.google.com/apikey", instructions: "Clave gratuita en aistudio.google.com/apikey" },
    ],
  },
  {
    id: "qwen", organization: "Alibaba", displayName: "Qwen", category: "cloud",
    connections: [
      { id: "qwen-code", label: "Cuenta de Qwen", type: "oauth", icon: <Terminal size={11} />, instructions: "npm install -g @qwen-code/qwen-code" },
    ],
  },
  {
    id: "augment", organization: "Augment Code", displayName: "Augment Code", category: "cloud",
    connections: [
      { id: "augment", label: "Cuenta de Augment", type: "oauth", icon: <Terminal size={11} />, instructions: "npm install -g @augmentcode/auggie" },
    ],
  },
  {
    id: "openrouter", organization: "OpenRouter", displayName: "OpenRouter", category: "gateway",
    connections: [
      { id: "openrouter", label: "Cuenta de OpenRouter", type: "api_key", signIn: true, icon: <Globe size={11} />, keysUrl: "https://openrouter.ai/settings/keys", instructions: "Get key at openrouter.ai" },
    ],
  },
  {
    id: "deepseek", organization: "DeepSeek", displayName: "DeepSeek", category: "cloud",
    connections: [
      { id: "deepseek-api", label: "DeepSeek API", type: "api_key", icon: <Key size={11} />, keysUrl: "https://platform.deepseek.com/api_keys", instructions: "Get key at platform.deepseek.com" },
    ],
  },
  {
    id: "xai", organization: "xAI", displayName: "xAI / Grok", category: "cloud",
    connections: [
      { id: "xai-api", label: "xAI API", type: "api_key", icon: <Key size={11} />, keysUrl: "https://console.x.ai", instructions: "Get key at console.x.ai" },
    ],
  },
  {
    id: "groq", organization: "Groq", displayName: "Groq", category: "cloud",
    connections: [
      { id: "groq-api", label: "Groq API", type: "api_key", icon: <Key size={11} />, keysUrl: "https://console.groq.com/keys", instructions: "Get key at console.groq.com" },
    ],
  },
  {
    id: "mistral", organization: "Mistral AI", displayName: "Mistral", category: "cloud",
    connections: [
      { id: "mistral-api", label: "Mistral API", type: "api_key", icon: <Key size={11} />, keysUrl: "https://console.mistral.ai/api-keys", instructions: "Get key at console.mistral.ai" },
    ],
  },
  {
    id: "nvidia", organization: "NVIDIA", displayName: "NVIDIA NIM", category: "cloud",
    connections: [
      { id: "nvidia-api", label: "NVIDIA API (Nemotron, Llama, DeepSeek…)", type: "api_key", icon: <Key size={11} />, keysUrl: "https://build.nvidia.com/settings/api-keys", instructions: "Get key at build.nvidia.com" },
    ],
  },
  {
    id: "cerebras", organization: "Cerebras", displayName: "Cerebras", category: "cloud",
    connections: [
      { id: "cerebras-api", label: "Cerebras API", type: "api_key", icon: <Key size={11} />, keysUrl: "https://cloud.cerebras.ai", instructions: "Get key at cloud.cerebras.ai" },
    ],
  },
  {
    id: "together", organization: "Together AI", displayName: "Together AI", category: "cloud",
    connections: [
      { id: "together-api", label: "Together API", type: "api_key", icon: <Key size={11} />, keysUrl: "https://api.together.ai/settings/api-keys", instructions: "Get key at api.together.ai" },
    ],
  },
  {
    id: "fireworks", organization: "Fireworks AI", displayName: "Fireworks AI", category: "cloud",
    connections: [
      { id: "fireworks-api", label: "Fireworks API", type: "api_key", icon: <Key size={11} />, keysUrl: "https://fireworks.ai/account/api-keys", instructions: "Get key at fireworks.ai" },
    ],
  },
  {
    id: "huggingface", organization: "Hugging Face", displayName: "Hugging Face", category: "gateway",
    connections: [
      { id: "huggingface-api", label: "Hugging Face token", type: "api_key", icon: <Key size={11} />, keysUrl: "https://huggingface.co/settings/tokens", instructions: "Get token at huggingface.co/settings/tokens" },
    ],
  },
  {
    id: "ollama", organization: "Ollama", displayName: "Ollama", category: "local",
    connections: [
      { id: "ollama", label: "Ollama Local", type: "local", icon: <Server size={11} />, instructions: "Install from ollama.ai and run `ollama serve`" },
    ],
  },
  {
    id: "omni-route", organization: "OmniRoute", displayName: "OmniRoute", category: "gateway",
    connections: [
      { id: "omni-route", label: "Local Gateway", type: "local", icon: <Server size={11} />, instructions: "Start OmniRoute server locally" },
    ],
  },
];
