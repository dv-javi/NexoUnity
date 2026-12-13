// Core domain types for Nexo Unity

export type ProviderType = "cli" | "api" | "local" | "gateway";
export type AuthMethod =
  | "browser_oauth"
  | "api_key"
  | "google_oauth"
  | "none"
  | "token"
  | "basic";
export type AuthStatus =
  | "connected"
  | "disconnected"
  | "expired"
  | "error"
  | "pending";
export type SessionStatus = "idle" | "running" | "streaming" | "error" | "completed";
export type AgentRole =
  | "architect"
  | "developer"
  | "reviewer"
  | "debugger"
  | "researcher"
  | "security"
  | "qa"
  | "devops"
  | "designer"
  | "documentation";

export interface Provider {
  id: string;
  name: string;
  displayName: string;
  providerType: ProviderType;
  authMethod: AuthMethod;
  endpoint?: string;
  isEnabled: boolean;
  isDefault: boolean;
  capabilities: ProviderCapabilities;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderCapabilities {
  streaming: boolean;
  toolUse: boolean;
  fileAttachments: boolean;
  contextManagement: boolean;
  sessionResume: boolean;
  modelDiscovery: boolean;
  usageReporting: boolean;
  cancellation: boolean;
  vision: boolean;
  thinking: boolean;
}

export interface Account {
  id: string;
  providerId: string;
  displayName: string;
  email?: string;
  planType?: string;
  authStatus: AuthStatus;
  lastVerifiedAt?: string;
  lastActivityAt?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface Model {
  id: string;
  name: string;
  providerId: string;
  contextWindow?: number;
  maxOutput?: number;
  capabilities: Partial<ProviderCapabilities>;
  pricing?: {
    inputPer1kTokens?: number;
    outputPer1kTokens?: number;
    currency: string;
  };
  isAvailable: boolean;
}

export interface Session {
  id: string;
  accountId?: string;
  providerId: string;
  modelId?: string;
  title?: string;
  workspacePath?: string;
  status: SessionStatus;
  tokenInput: number;
  tokenOutput: number;
  tokenCacheRead: number;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  sessionId: string;
  role: "user" | "assistant" | "tool" | "system";
  content: string;
  modelId?: string;
  tokenInput?: number;
  tokenOutput?: number;
  durationMs?: number;
  metadata?: MessageMetadata;
  createdAt: string;
}

export interface MessageMetadata {
  thinking?: string;
  toolCalls?: ToolCall[];
  stopReason?: string;
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  output?: string;
  status: "pending" | "running" | "success" | "error";
  durationMs?: number;
}

export interface Workspace {
  id: string;
  name: string;
  path: string;
  description?: string;
  isActive: boolean;
  lastOpenedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DetectedProvider {
  id: string;
  name: string;
  providerType: string;
  detected: boolean;
  version?: string;
  path?: string;
  configPath?: string;
  authMethod: string;
  notes?: string;
}

export interface SystemInfo {
  os: string;
  arch: string;
  version: string;
  hostname: string;
}

export interface ToolStatus {
  name: string;
  available: boolean;
  version?: string;
  path?: string;
}

export interface ProviderStatus {
  id: string;
  reachable: boolean;
  latencyMs?: number;
  error?: string;
}

// Navigation
export type NavSection =
  | "home"
  | "workspace"
  | "sessions"
  | "agents"
  | "accounts"
  | "extensions"
  | "context"
  | "intelligence"
  | "tasks"
  | "mcp"
  | "analytics"
  | "settings";

// Two-level navigation: ModuleDock → ContextPanel → Section
export type Module =
  | "home"
  | "workspace"
  | "agents"
  | "intelligence"
  | "extensions"
  | "system";

export const SECTION_TO_MODULE: Record<NavSection, Module> = {
  home:         "home",
  workspace:    "workspace",
  sessions:     "workspace",
  agents:       "agents",
  accounts:     "intelligence",
  context:      "intelligence",
  intelligence: "intelligence",
  extensions:   "extensions",
  mcp:          "extensions",
  tasks:        "system",
  analytics:    "system",
  settings:     "system",
};

/** A newer signed release published on GitHub (returned by ipc.updater.check). */
export interface UpdateInfo {
  version: string;
  notes: string | null;
}

/** Signed-in Nexo Unity user (profile only; tokens stay in the Rust/Keychain side). */
export interface AuthUser {
  id: string;
  email: string | null;
  name: string | null;
  avatar: string | null;
}

// ── Plan usage ─────────────────────────────────────────────────────────────

export interface UsageWindow {
  label: string;
  usedPercent: number;
  /** Unix seconds; null when unknown or already reset. */
  resetsAt: number | null;
}

export interface ProviderUsage {
  providerId: string;
  name: string;
  plan: string | null;
  windows: UsageWindow[];
  spend: string | null;
  asOf: number | null;
}

/** A signed-in account of a provider's official tool (Claude Code, Codex, Gemini CLI). */
export interface ProviderAccount {
  providerId: string;
  slot: string;
  email: string | null;
  plan: string | null;
  isDefault: boolean;
  usage: ProviderUsage | null;
}

// ── Skills & plugins library (Claude Code formats) ─────────────────────────

export interface LibrarySkill {
  name: string;
  description: string;
  /** "user" for ~/.claude/skills, otherwise the plugin that ships it. */
  source: string;
}

export interface LibraryPlugin {
  id: string;
  name: string;
  marketplace: string;
  description: string;
  version: string | null;
  category: string | null;
  installed: boolean;
  enabled: boolean;
  /** Ships a hooks module: changes Claude's own interface or behaviour. */
  isMod: boolean;
}

export interface Library {
  skills: LibrarySkill[];
  plugins: LibraryPlugin[];
  marketplaces: string[];
  claudeInstalled: boolean;
}

export type LibraryAction = "install" | "uninstall" | "enable" | "disable" | "add-marketplace" | "remove-skill";

// ── Agent run results (Claude Code stream-json) ────────────────────────────

export interface AgentDenial {
  tool: string;
  detail: string;
}

export interface AgentResult {
  sessionId: string;
  providerId: string;
  agentSessionId: string | null;
  summary: string;
  tools: [string, number][];
  denials: AgentDenial[];
  inputTokens: number;
  outputTokens: number;
  isError: boolean;
}

// ── Claude Code chats (~/.claude/projects) ───────────────────────────────────
export interface ChatSummary { id: string; title: string; updated: number }
export interface ChatProject { path: string; name: string; chats: ChatSummary[] }
export interface ChatLine { role: "user" | "assistant"; text: string }
