-- Migration 004: Nexo Unity user accounts (Clerk identity or local guest)
-- and the AI providers each account selected at sign-up.
CREATE TABLE IF NOT EXISTS user_accounts (
    id TEXT PRIMARY KEY,             -- Clerk user id (sub) or 'guest'
    kind TEXT NOT NULL,              -- 'clerk' | 'guest'
    email TEXT,
    display_name TEXT,
    avatar_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_login_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_providers (
    user_id TEXT NOT NULL REFERENCES user_accounts(id) ON DELETE CASCADE,
    provider_id TEXT NOT NULL,       -- provider org id, e.g. 'anthropic', 'ollama'
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, provider_id)
);
