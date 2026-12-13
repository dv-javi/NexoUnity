import Database from "@tauri-apps/plugin-sql";
import type { AgentResult } from "@/types";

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
  /** Claude's last result (first line: the tools it used), for the notch. */
  summary?: string | null;
  /** Claude's own conversation id, to continue the chat. */
  agent_session_id?: string | null;
  /** JSON [{tool, detail}] of tools Claude was not allowed to use, or null. */
  permission_request?: string | null;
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

export interface DbMessage {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

/** A chat's messages: the prompts and the replies, oldest first. */
export const dbMessages = {
  list: async (sessionId: string): Promise<DbMessage[]> => {
    const d = await db();
    return d.select<DbMessage[]>("SELECT * FROM messages WHERE session_id = ? ORDER BY created_at, rowid", [sessionId]);
  },
  add: async (sessionId: string, role: DbMessage["role"], content: string): Promise<void> => {
    const d = await db();
    await d.execute("INSERT INTO messages (id, session_id, role, content) VALUES (?, ?, ?, ?)", [
      crypto.randomUUID(), sessionId, role, content,
    ]);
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
    await d.execute("DELETE FROM messages WHERE session_id = ?", [id]); // foreign keys are off
    await d.execute("DELETE FROM sessions WHERE id = ?", [id]);
  },

  /** Stores what a Claude run ended with: summary, tokens, conversation id and any permission it lacked. */
  recordResult: async (r: AgentResult): Promise<void> => {
    const d = await db();
    const tools = r.tools.map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(", ");
    const summary = (tools ? `Usó ${tools}\n` : "") + r.summary;
    await d.execute(
      `UPDATE sessions SET summary = ?, agent_session_id = COALESCE(?, agent_session_id), permission_request = ?,
         token_input = token_input + ?, token_output = token_output + ?, status = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [summary, r.agentSessionId, r.denials.length ? JSON.stringify(r.denials) : null,
        r.inputTokens, r.outputTokens, r.isError ? "error" : "completed", r.sessionId],
    );
  },

  /** Marks a run finished, unless its result already set the status. */
  markDone: async (id: string): Promise<void> => {
    const d = await db();
    await d.execute("UPDATE sessions SET status = 'completed', updated_at = datetime('now') WHERE id = ? AND status = 'running'", [id]);
  },

  clearPermission: async (id: string): Promise<void> => {
    const d = await db();
    await d.execute("UPDATE sessions SET permission_request = NULL WHERE id = ?", [id]);
  },

  /** Tokens used today, per provider. */
  tokensToday: async (): Promise<{ provider_id: string; input: number; output: number }[]> => {
    const d = await db();
    return d.select(
      `SELECT provider_id, SUM(token_input) AS input, SUM(token_output) AS output FROM sessions
       WHERE date(updated_at) = date('now') GROUP BY provider_id ORDER BY SUM(token_input + token_output) DESC`,
    );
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
