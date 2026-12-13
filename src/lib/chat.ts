import { listen } from "@tauri-apps/api/event";
import { dbMessages, dbSessions, type DbSession } from "@/lib/db";
import { ipc } from "@/lib/ipc";
import { useAppStore } from "@/stores/app";
import type { PermissionMode } from "@/types";

/**
 * One turn of a chat: saves the prompt, runs the agent in the chat's folder (continuing the same
 * Claude conversation) and lets the main window save the reply when `agent:result` arrives.
 * The chat row id doubles as the run id, so events are `agent:data:<chat id>`.
 */
export async function sendTurn(
  s: DbSession,
  prompt: string,
  opts: { allowedTools?: string[]; permissionMode?: PermissionMode } = {},
) {
  await dbMessages.add(s.id, "user", prompt);
  await dbSessions.updateStatus(s.id, "running");
  // A run that dies without a result (crash, Stop) must not stay "running".
  const off = await listen(`agent:exit:${s.id}`, () => {
    void dbSessions.markDone(s.id);
    void off();
  });
  try {
    await ipc.agents.start({
      providerId: s.provider_id,
      sessionId: s.id,
      cwd: s.workspace_path ?? undefined,
      prompt,
      resume: s.provider_id === "claude-code" ? (s.agent_session_id ?? undefined) : undefined,
      allowedTools: opts.allowedTools,
      permissionMode: s.provider_id === "claude-code" ? (opts.permissionMode ?? useAppStore.getState().permissionMode) : undefined,
    });
  } catch (e) {
    off();
    await dbMessages.add(s.id, "assistant", `Error: ${String(e)}`);
    await dbSessions.updateStatus(s.id, "error");
  }
}

/** Creates a chat for a first prompt and runs it; returns the new chat's id. */
export async function startChat(prompt: string, cwd: string | null, providerId: string): Promise<string> {
  const id = crypto.randomUUID();
  const title = prompt.split("\n")[0].slice(0, 60);
  await dbSessions.create({ id, provider_id: providerId, model_id: null, title, workspace_path: cwd, status: "idle", token_input: 0, token_output: 0 });
  const s = await dbSessions.get(id);
  if (s) void sendTurn(s, prompt);
  return id;
}

export const PERMISSION_MODES: { id: PermissionMode; label: string; hint: string }[] = [
  { id: "default", label: "Preguntar", hint: "Pide permiso para editar y ejecutar" },
  { id: "acceptEdits", label: "Editar sin preguntar", hint: "Edita archivos; pide permiso para comandos" },
  { id: "plan", label: "Solo planificar", hint: "Lee y propone un plan, sin cambiar nada" },
  { id: "bypassPermissions", label: "Sin restricciones", hint: "Hace todo sin preguntar. Úsalo con cuidado" },
];
