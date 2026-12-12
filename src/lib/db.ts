import Database from "@tauri-apps/plugin-sql";

let _db: Database | null = null;

async function db(): Promise<Database> {
  if (!_db) _db = await Database.load("sqlite:nexo_unity.db");
  return _db;
}

export interface DbSession {
  id: string;
  provider_id: string;
  model_id: string | null;
  title: string | null;
  workspace_path: string | null;
  status: string;
  token_input: number;
  token_output: number;
  created_at: string;
  updated_at: string;
}

export interface DbTask {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  provider_id: string | null;
  session_id: string | null;
  output: string | null;
  retry_count: number;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export const dbTasks = {
  list: async (limit = 100): Promise<DbTask[]> => {
    const d = await db();
    return d.select<DbTask[]>(
      "SELECT * FROM tasks ORDER BY CASE priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, created_at DESC LIMIT ?",
      [limit],
    );
  },

  create: async (row: Pick<DbTask, "id" | "title" | "description" | "priority" | "provider_id">): Promise<void> => {
    const d = await db();
    await d.execute(
      "INSERT INTO tasks (id, title, description, priority, provider_id) VALUES (?, ?, ?, ?, ?)",
      [row.id, row.title, row.description, row.priority, row.provider_id],
    );
  },

  updateStatus: async (id: string, status: string, output?: string): Promise<void> => {
    const d = await db();
    await d.execute(
      `UPDATE tasks SET status = ?, output = ?, updated_at = datetime('now'),
       completed_at = CASE WHEN ? IN ('completed','failed','cancelled') THEN datetime('now') ELSE NULL END
       WHERE id = ?`,
      [status, output ?? null, status, id],
    );
  },

  delete: async (id: string): Promise<void> => {
    const d = await db();
    await d.execute("DELETE FROM tasks WHERE id = ?", [id]);
  },
};

export const dbSessions = {
  list: async (limit = 50): Promise<DbSession[]> => {
    const d = await db();
    return d.select<DbSession[]>(
      "SELECT * FROM sessions ORDER BY updated_at DESC LIMIT ?",
      [limit],
    );
  },

  get: async (id: string): Promise<DbSession | null> => {
    const d = await db();
    const rows = await d.select<DbSession[]>("SELECT * FROM sessions WHERE id = ?", [id]);
    return rows[0] ?? null;
  },

  create: async (row: Omit<DbSession, "created_at" | "updated_at">): Promise<void> => {
    const d = await db();
    await d.execute(
      `INSERT INTO sessions (id, provider_id, model_id, title, workspace_path, status, token_input, token_output)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.id,
        row.provider_id,
        row.model_id,
        row.title,
        row.workspace_path,
        row.status,
        row.token_input,
        row.token_output,
      ],
    );
  },

  updateStatus: async (id: string, status: string): Promise<void> => {
    const d = await db();
    await d.execute(
      "UPDATE sessions SET status = ?, updated_at = datetime('now') WHERE id = ?",
      [status, id],
    );
  },

  delete: async (id: string): Promise<void> => {
    const d = await db();
    await d.execute("DELETE FROM sessions WHERE id = ?", [id]);
  },
};

// ── User accounts (Clerk identity or local guest) and their chosen providers ──

export const dbAccounts = {
  /** Records the sign-in; created on first login, refreshed after. */
  upsert: async (u: { id: string; kind: "clerk" | "guest"; email?: string | null; name?: string | null; avatar?: string | null }): Promise<void> => {
    const d = await db();
    await d.execute(
      `INSERT INTO user_accounts (id, kind, email, display_name, avatar_url) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET email = excluded.email, display_name = excluded.display_name,
         avatar_url = excluded.avatar_url, last_login_at = datetime('now')`,
      [u.id, u.kind, u.email ?? null, u.name ?? null, u.avatar ?? null],
    );
  },

  providers: async (userId: string): Promise<string[]> => {
    const d = await db();
    const rows = await d.select<{ provider_id: string }[]>(
      "SELECT provider_id FROM user_providers WHERE user_id = ? ORDER BY created_at",
      [userId],
    );
    return rows.map((r) => r.provider_id);
  },

  setProviders: async (userId: string, providerIds: string[]): Promise<void> => {
    const d = await db();
    await d.execute("DELETE FROM user_providers WHERE user_id = ?", [userId]);
    for (const pid of providerIds) {
      await d.execute("INSERT INTO user_providers (user_id, provider_id) VALUES (?, ?)", [userId, pid]);
    }
  },
};
