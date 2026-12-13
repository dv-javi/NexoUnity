import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import type {
  PermissionMode,
  Library,
  LibraryAction,
  ProviderAccount,
  ProviderUsage,
  AuthUser,
  DetectedProvider,
  ProviderStatus,
  SystemInfo,
  ToolStatus,
  UpdateInfo,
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

// Runtime normalization — handles both camelCase (current Rust output) and
// snake_case (legacy/safety) so a serialization regression never causes a crash.
function normalizeProvider(raw: unknown): DetectedProvider {
  const p = raw as Record<string, unknown>;
  return {
    id:           typeof p.id   === "string" ? p.id   : String(p.id   ?? ""),
    name:         typeof p.name === "string" ? p.name : String(p.name ?? ""),
    providerType: typeof p.providerType === "string" ? p.providerType
                : typeof p.provider_type === "string" ? p.provider_type
                : "unknown",
    detected:     Boolean(p.detected),
    version:      typeof p.version === "string" ? p.version : undefined,
    path:         typeof p.path    === "string" ? p.path    : undefined,
    configPath:   typeof p.configPath === "string" ? p.configPath
                : typeof p.config_path === "string" ? p.config_path
                : undefined,
    authMethod:   typeof p.authMethod  === "string" ? p.authMethod
                : typeof p.auth_method === "string" ? p.auth_method
                : "none",
    notes:        typeof p.notes === "string" ? p.notes : undefined,
  };
}

function normalizeProviderStatus(raw: unknown): ProviderStatus {
  const p = raw as Record<string, unknown>;
  return {
    id:        typeof p.id        === "string"  ? p.id        : String(p.id ?? ""),
    reachable: Boolean(p.reachable),
    latencyMs: typeof p.latencyMs  === "number" ? p.latencyMs
             : typeof p.latency_ms === "number" ? p.latency_ms
             : undefined,
    error:     typeof p.error === "string" ? p.error : undefined,
  };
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
    detect: () =>
      invoke<unknown[]>("detect_providers").then((arr) => arr.map(normalizeProvider)),
    getStatus: (providerId: string) =>
      invoke<unknown>("get_provider_status", { providerId }).then(normalizeProviderStatus),
    listModels: (providerId: string, endpoint?: string) =>
      invoke<ModelInfo[]>("list_provider_models", { providerId, endpoint }),
    checkAuth: (providerId: string) =>
      invoke<ProviderAuthStatus>("check_provider_auth", { providerId }),
    /** Validates the key against the provider, then stores it in the Keychain. */
    connectApiKey: (providerId: string, key: string) =>
      invoke<ConnectResult>("connect_api_key", { providerId, key }),
    disconnect: (providerId: string) =>
      invoke<ConnectResult>("disconnect_provider", { providerId }),
    /** Provider ids with a stored key (never the keys themselves). */
    connectedKeys: () => invoke<string[]>("list_connected_keys"),
    /** OpenRouter sign-in in the secure sheet; the issued key goes to the Keychain. */
    connectOpenRouter: (providerId?: string) => invoke<ConnectResult>("connect_openrouter_oauth", { providerId }),
    /** Plan limits (5 h / weekly…) and spend per provider. */
    usage: () => invoke<ProviderUsage[]>("provider_usage"),
    /** Installs the provider's official tool if needed and runs its browser sign-in. */
    /** slot omitted = add a new account (max 5 per provider). */
    accountLogin: (providerId: string, slot?: string) => invoke<ConnectResult>("account_login", { providerId, slot }),
    accountLogout: (providerId: string, slot: string) => invoke<ConnectResult>("account_logout", { providerId, slot }),
    accounts: () => invoke<ProviderAccount[]>("list_accounts"),
    openCliLogin: (providerId: string) =>
      invoke<ConnectResult>("open_cli_login", { providerId }),
  },

  dialog: {
    /** Native folder picker; null when cancelled. */
    pickFolder: async (title: string) => {
      const picked = await openDialog({ directory: true, multiple: false, title });
      return typeof picked === "string" ? picked : null;
    },
  },

  notch: {
    show: (visible: boolean) => invoke<void>("notch_show", { visible }),
    expand: (expanded: boolean, focus = false) => invoke<void>("notch_expand", { expanded, focus }),
  },

  library: {
    list: () => invoke<Library>("library_list"),
    act: (action: LibraryAction, target: string) => invoke<ConnectResult>("library_action", { action, target }),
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
      /** Claude Code: continue this conversation. */
      resume?: string;
      /** Claude Code: tools the user has just allowed. */
      allowedTools?: string[];
      /** Claude Code: --permission-mode. */
      permissionMode?: PermissionMode;
    }) => invoke<{ pty_id: string }>("start_agent_session", opts),
  },

  mcp: {
    listServers: () => invoke<McpServer[]>("list_mcp_servers"),
    /** target: a command line (`npx -y pkg`) or an http(s) URL */
    add: (name: string, target: string) =>
      invoke<ConnectResult>("add_mcp_server", { name, target }),
    remove: (name: string) => invoke<ConnectResult>("remove_mcp_server", { name }),
  },

  auth: {
    /** Restores the Keychain session, if any. */
    restore: () => invoke<AuthStep>("auth_restore"),
    emailSignIn: (email: string, password: string) =>
      invoke<AuthStep>("auth_email_sign_in", { email, password }),
    /** Creates the account and emails a verification code (needsCode). */
    emailSignUp: (email: string, password: string, name?: string) =>
      invoke<AuthStep>("auth_email_sign_up", { email, password, name }),
    /** Emails a password-reset code (needsCode). */
    resetStart: (email: string) => invoke<AuthStep>("auth_reset_start", { email }),
    /** Finishes sign-up verification, or password reset when newPassword is given. */
    verifyCode: (code: string, newPassword?: string) =>
      invoke<AuthStep>("auth_verify_code", { code, newPassword }),
    resendCode: () => invoke<AuthStep>("auth_resend_code"),
    /** GitHub / Google / Microsoft in the macOS secure sign-in sheet. */
    oauth: (provider: "github" | "google" | "microsoft") => invoke<AuthStep>("auth_oauth", { provider }),
    signOut: () => invoke<boolean>("auth_sign_out"),
    avatar: (url: string) => invoke<string | null>("auth_avatar", { url }),
  },

  window: {
    finishSplash: () => invoke<void>("finish_splash"),
    /** Brings the main window to the front (from the notch). */
    showMain: () => invoke<void>("show_main"),
    replaySplash: () => invoke<void>("replay_splash"),
  },

  updater: {
    check: () => invoke<UpdateInfo | null>("check_update"),
    /** Downloads, verifies and installs, then relaunches the app (never resolves on success). */
    install: () => invoke<void>("install_update"),
  },
};

export interface McpServer {
  id: string;
  name: string;
  command: string;
  args: string[];
  source: string;
  reachable: boolean;
  editable: boolean;
}

export interface AuthStep {
  user: AuthUser | null;
  needsCode: boolean;
  error: string | null;
}

export interface ConnectResult {
  ok: boolean;
  error: string | null;
}
