import Database from "@tauri-apps/plugin-sql";

let _db: Database | null = null;

async function db(): Promise<Database> {
  if (!_db) _db = await Database.load("sqlite:nexo_harness.db");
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
