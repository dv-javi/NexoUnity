import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Github, Loader2, Mail } from "lucide-react";
import { ipc } from "@/lib/ipc";
import { dbAccounts } from "@/lib/db";
import { PROVIDER_ORGS } from "@/lib/providerCatalog";
import { useAuthStore, activeAccountId, GUEST_ID } from "@/stores/auth";
import { cn } from "@/lib/utils";

const LOGO = "/assets/nexo-n-mark.png";

/**
 * Gates the app behind: 1) a Nexo Unity identity (Clerk account or local guest),
 * 2) that account having picked its AI providers.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { user, guest, setUser } = useAuthStore();
  const accountId = activeAccountId({ user, guest });

  // Restore the Keychain session once per launch.
  const restore = useQuery({
    queryKey: ["auth", "restore"],
    queryFn: async () => {
      const r = await ipc.auth.restore();
      if (r.user) {
        await dbAccounts.upsert({ ...r.user, kind: "clerk" });
        setUser(r.user);
      }
      return r;
    },
    staleTime: Infinity,
    retry: false,
  });

  const providers = useQuery({
    queryKey: ["account", accountId, "providers"],
    queryFn: () => dbAccounts.providers(accountId!),
    enabled: !!accountId,
  });

  if (restore.isLoading || (accountId && providers.isLoading)) {
    return <Frame><Loader2 size={16} className="animate-spin text-muted" /></Frame>;
  }
  if (!accountId) return <SignInScreen />;
  if ((providers.data ?? []).length === 0) return <ProviderPicker accountId={accountId} />;
  return <>{children}</>;
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="h-screen w-screen bg-black flex items-center justify-center" data-tauri-drag-region>
      {children}
    </div>
  );
}

function SignInScreen() {
  const { setUser, setGuest } = useAuthStore();
  const { data: configured = false } = useQuery({ queryKey: ["auth", "configured"], queryFn: ipc.auth.configured });

  const signIn = useMutation({
    mutationFn: ipc.auth.signIn,
    onSuccess: async (r) => {
      if (!r.user) return;
      await dbAccounts.upsert({ ...r.user, kind: "clerk" });
      setUser(r.user);
    },
  });
  const continueAsGuest = async () => {
    await dbAccounts.upsert({ id: GUEST_ID, kind: "guest", name: "Invitado" });
    setGuest(true);
  };
  const error = signIn.data?.error ?? (signIn.error ? String(signIn.error) : null);

  return (
    <Frame>
      <div className="w-[340px] flex flex-col items-center text-center">
        <img src={LOGO} alt="" className="w-16 h-auto mb-6" draggable={false} />
        <h1 className="text-lg font-semibold text-platinum">Bienvenido a Nexo Unity</h1>
        <p className="text-xs text-muted mt-1.5 mb-7">Inicia sesión para guardar tus proveedores en tu cuenta.</p>

        {configured && (
          <button
            onClick={() => signIn.mutate()}
            disabled={signIn.isPending}
            className="w-full h-10 rounded-md text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-60"
            style={{ background: "#F2F2F2", color: "#000" }}
          >
            {signIn.isPending ? <Loader2 size={14} className="animate-spin" /> : null}
            {signIn.isPending ? "Esperando al navegador…" : "Iniciar sesión o crear cuenta"}
          </button>
        )}
        {configured && (
          <div className="flex items-center justify-center gap-3 mt-3 text-2xs text-muted">
            <span className="flex items-center gap-1"><Github size={10} /> GitHub</span>
            <span className="flex items-center gap-1"><GoogleMark /> Google</span>
            <span className="flex items-center gap-1"><MicrosoftMark /> Microsoft</span>
            <span className="flex items-center gap-1"><Mail size={10} /> Correo</span>
          </div>
        )}
        {signIn.isPending && (
          <p className="text-2xs text-muted mt-3">
            Termina en el navegador; Nexo continúa solo al volver.{" "}
            <button onClick={() => void ipc.auth.cancel()} className="underline text-chrome hover:text-platinum">
              Cancelar
            </button>
          </p>
        )}
        {error && <p className="text-2xs mt-3" style={{ color: "#EF4444" }}>{error}</p>}
        {!configured && (
          <p className="text-2xs text-muted">El inicio de sesión con cuenta llegará en una próxima versión.</p>
        )}

        <div className="w-full flex items-center gap-3 my-6">
          <div className="flex-1 h-px bg-white/[0.08]" />
          <span className="text-2xs text-muted">o</span>
          <div className="flex-1 h-px bg-white/[0.08]" />
        </div>
        <button
          onClick={continueAsGuest}
          disabled={signIn.isPending}
          className="w-full h-9 rounded-md text-xs text-chrome hover:text-platinum hover:bg-white/[0.04] disabled:opacity-40"
          style={{ border: "1px solid rgba(255,255,255,0.1)" }}
        >
          Continuar como invitado
        </button>
        <p className="text-2xs text-muted mt-2">Los datos del invitado se quedan solo en este Mac.</p>
      </div>
    </Frame>
  );
}

function ProviderPicker({ accountId }: { accountId: string }) {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [picked, setPicked] = useState<string[]>([]);
  const { data: detected = [] } = useQuery({ queryKey: ["providers", "detected"], queryFn: ipc.providers.detect });

  // Preselect providers already installed on this Mac.
  useEffect(() => {
    const found = PROVIDER_ORGS.filter((o) => o.connections.some((c) => detected.find((d) => d.id === c.id)?.detected)).map((o) => o.id);
    if (found.length) setPicked((p) => (p.length ? p : found));
  }, [detected]);

  const save = useMutation({
    mutationFn: () => dbAccounts.setProviders(accountId, picked),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["account", accountId] }),
  });
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <Frame>
      <div className="w-[560px] flex flex-col">
        <h1 className="text-lg font-semibold text-platinum">
          {user?.name ? `Hola, ${user.name.split(" ")[0]}` : "Elige tus proveedores"}
        </h1>
        <p className="text-xs text-muted mt-1.5 mb-5">
          Marca los proveedores de IA que vas a usar. Se guardan en tu cuenta y puedes cambiarlos luego en Proveedores.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {PROVIDER_ORGS.map((o) => {
            const on = picked.includes(o.id);
            return (
              <button
                key={o.id}
                onClick={() => toggle(o.id)}
                className={cn("h-11 px-3 rounded-md flex items-center justify-between text-xs transition-colors", on ? "text-platinum" : "text-muted hover:text-chrome")}
                style={{ background: on ? "rgba(255,255,255,0.07)" : "#080808", border: `1px solid rgba(255,255,255,${on ? 0.22 : 0.06})` }}
              >
                {o.displayName}
                {on && <Check size={12} />}
              </button>
            );
          })}
        </div>
        {save.error && <p className="text-2xs mt-3" style={{ color: "#EF4444" }}>{String(save.error)}</p>}
        <button
          onClick={() => save.mutate()}
          disabled={picked.length === 0 || save.isPending}
          className="self-end mt-6 h-9 px-4 rounded-md text-xs font-medium disabled:opacity-40"
          style={{ background: "#F2F2F2", color: "#000" }}
        >
          Continuar
        </button>
      </div>
    </Frame>
  );
}

function GoogleMark() {
  return (
    <svg width="10" height="10" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function MicrosoftMark() {
  return (
    <svg width="10" height="10" viewBox="0 0 22 22" aria-hidden>
      <path fill="#F25022" d="M0 0h10v10H0z" />
      <path fill="#7FBA00" d="M12 0h10v10H12z" />
      <path fill="#00A4EF" d="M0 12h10v10H0z" />
      <path fill="#FFB900" d="M12 12h10v10H12z" />
    </svg>
  );
}
