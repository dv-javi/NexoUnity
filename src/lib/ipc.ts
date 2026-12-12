import { invoke } from "@tauri-apps/api/core";
import type {
  DetectedProvider,
  ProviderStatus,
  SystemInfo,
  ToolStatus,
} from "@/types";

export interface ModelInfo {
  id: string;
  name: string;
  size_bytes: number | null;
  provider_id: string;
}

export interface ProviderAuthStatus {
  provider_id: string;
  authenticated: boolean;
  method: string;
  detail: string | null;
}

// Typed wrappers around Tauri IPC commands

export const ipc = {
  system: {
    getInfo: () => invoke<SystemInfo>("get_system_info"),
    checkTool: (name: string) => invoke<ToolStatus>("check_tool", { name }),
  },

  credentials: {
    store: (key: string, value: string) =>
      invoke<{ success: boolean; error?: string }>("store_credential", { key, value }),
    get: (key: string) =>
      invoke<{ value: string | null; error?: string }>("get_credential", { key }),
    delete: (key: string) =>
      invoke<{ success: boolean; error?: string }>("delete_credential", { key }),
    listKeys: () => invoke<string[]>("list_credential_keys"),
  },

  providers: {
    detect: () => invoke<DetectedProvider[]>("detect_providers"),
    getStatus: (providerId: string) =>
      invoke<ProviderStatus>("get_provider_status", { providerId }),
    listModels: (providerId: string, endpoint?: string) =>
      invoke<ModelInfo[]>("list_provider_models", { providerId, endpoint }),
    checkAuth: (providerId: string) =>
      invoke<ProviderAuthStatus>("check_provider_auth", { providerId }),
  },

  pty: {
    create: (opts: {
      shell?: string;
      cwd?: string;
      rows: number;
      cols: number;
    }) => invoke<{ id: string }>("create_pty_session", opts),
    write: (sessionId: string, data: string) =>
      invoke<{ success: boolean; error?: string }>("write_pty", { sessionId, data }),
    resize: (sessionId: string, rows: number, cols: number) =>
      invoke<{ success: boolean; error?: string }>("resize_pty", { sessionId, rows, cols }),
    close: (sessionId: string) =>
      invoke<{ success: boolean; error?: string }>("close_pty", { sessionId }),
  },

  agents: {
    start: (opts: {
      providerId: string;
      sessionId: string;
      cwd?: string;
      prompt?: string;
    }) => invoke<{ pty_id: string }>("start_agent_session", opts),
  },

  mcp: {
    listServers: () => invoke<McpServer[]>("list_mcp_servers"),
  },
};

export interface McpServer {
  id: string;
  name: string;
  command: string;
  args: string[];
  source: string;
  reachable: boolean;
}
