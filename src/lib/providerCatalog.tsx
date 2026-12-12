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
}

export const PROVIDER_ORGS: ProviderOrg[] = [
  {
    id: "anthropic", organization: "Anthropic", displayName: "Anthropic", category: "cloud",
    connections: [
      { id: "claude-code",   label: "Cuenta de Claude", type: "oauth", icon: <Terminal size={11} />, instructions: "npm install -g @anthropic-ai/claude-code" },
      { id: "anthropic-api", label: "Anthropic API", type: "api_key", icon: <Key size={11} />,      instructions: "Get key at console.anthropic.com" },
    ],
  },
  {
    id: "openai", organization: "OpenAI", displayName: "OpenAI", category: "cloud",
    connections: [
      { id: "codex", label: "Cuenta de ChatGPT", type: "oauth", icon: <Terminal size={11} />, instructions: "npm install -g @openai/codex" },
      { id: "openai-api", label: "OpenAI API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at platform.openai.com" },
    ],
  },
  {
    id: "google", organization: "Google", displayName: "Google", category: "cloud",
    connections: [
      { id: "gemini-cli", label: "Cuenta de Google", type: "oauth",   icon: <Terminal size={11} />, instructions: "npm install -g @google/gemini-cli" },
      { id: "gemini-api", label: "Gemini API",       type: "api_key", icon: <Key size={11} />,      instructions: "Get key at aistudio.google.com/apikey" },
    ],
  },
  {
    id: "openrouter", organization: "OpenRouter", displayName: "OpenRouter", category: "gateway",
    connections: [
      { id: "openrouter", label: "Cuenta de OpenRouter", type: "api_key", signIn: true, icon: <Globe size={11} />, instructions: "Get key at openrouter.ai" },
    ],
  },
  {
    id: "deepseek", organization: "DeepSeek", displayName: "DeepSeek", category: "cloud",
    connections: [
      { id: "deepseek-api", label: "DeepSeek API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at platform.deepseek.com" },
    ],
  },
  {
    id: "xai", organization: "xAI", displayName: "xAI / Grok", category: "cloud",
    connections: [
      { id: "xai-api", label: "xAI API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at console.x.ai" },
    ],
  },
  {
    id: "groq", organization: "Groq", displayName: "Groq", category: "cloud",
    connections: [
      { id: "groq-api", label: "Groq API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at console.groq.com" },
    ],
  },
  {
    id: "mistral", organization: "Mistral AI", displayName: "Mistral", category: "cloud",
    connections: [
      { id: "mistral-api", label: "Mistral API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at console.mistral.ai" },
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
