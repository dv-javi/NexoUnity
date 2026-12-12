-- Migration 002: Multi-account provider architecture
-- Extends the existing providers/accounts tables with richer connection and profile data

-- ── Provider connections (typed connection methods per provider)
CREATE TABLE IF NOT EXISTS provider_connections (
    id TEXT PRIMARY KEY,
    provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    connection_type TEXT NOT NULL,  -- 'api_key' | 'oauth' | 'cli' | 'local'
    adapter_id TEXT NOT NULL,       -- e.g. 'claude-code', 'anthropic-api', 'ollama'
    endpoint TEXT,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ── Account profiles (independent auth contexts per connection)
CREATE TABLE IF NOT EXISTS account_profiles (
    id TEXT PRIMARY KEY,
    connection_id TEXT NOT NULL REFERENCES provider_connections(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    email TEXT,
    credential_ref TEXT,            -- Keychain service key (never the secret itself)
    auth_status TEXT NOT NULL DEFAULT 'unauthenticated',
    -- Distinct auth status values:
    -- 'unauthenticated' | 'installed' | 'authenticated' | 'available'
    -- | 'rate_limited' | 'offline' | 'error' | 'expired'
    verified_plan TEXT,
    is_default INTEGER NOT NULL DEFAULT 0,
    profile_location TEXT,          -- e.g. config file path for CLI-based auth
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_used_at TEXT
);

-- ── Model bindings per account
CREATE TABLE IF NOT EXISTS model_bindings (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES account_profiles(id) ON DELETE CASCADE,
    model_id TEXT NOT NULL,
    capabilities TEXT,              -- JSON: tool_use, vision, thinking, etc.
    availability TEXT NOT NULL DEFAULT 'unknown',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ── Routing preferences (per workspace/agent/session)
CREATE TABLE IF NOT EXISTS routing_preferences (
    id TEXT PRIMARY KEY,
    scope TEXT NOT NULL,            -- 'global' | 'workspace' | 'agent' | 'session'
    scope_id TEXT,
    provider_id TEXT REFERENCES providers(id) ON DELETE SET NULL,
    account_id TEXT REFERENCES account_profiles(id) ON DELETE SET NULL,
    model_id TEXT,
    priority INTEGER NOT NULL DEFAULT 0,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ── Extend sessions to persist account identity
-- Using additive columns only (no drops)
ALTER TABLE sessions ADD COLUMN account_profile_id TEXT REFERENCES account_profiles(id) ON DELETE SET NULL;
ALTER TABLE sessions ADD COLUMN connection_id TEXT REFERENCES provider_connections(id) ON DELETE SET NULL;

-- ── Indexes
CREATE INDEX IF NOT EXISTS idx_connections_provider ON provider_connections(provider_id);
CREATE INDEX IF NOT EXISTS idx_profiles_connection  ON account_profiles(connection_id);
CREATE INDEX IF NOT EXISTS idx_models_account       ON model_bindings(account_id);
CREATE INDEX IF NOT EXISTS idx_routing_scope        ON routing_preferences(scope, scope_id);
