import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Github, Loader2 } from "lucide-react";
import { ipc, type AuthStep } from "@/lib/ipc";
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

type Mode = "signin" | "signup" | "verify" | "forgot" | "reset";
type OAuthProvider = "github" | "google" | "microsoft";

function SignInScreen() {
  const { setUser, setGuest } = useAuthStore();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: async (step: () => Promise<AuthStep>) => step(),
    onMutate: () => { setError(null); setNotice(null); },
    onSuccess: async (r) => {
      if (r.error) return setError(r.error);
      if (r.user) {
        await dbAccounts.upsert({ ...r.user, kind: "clerk" });
        return setUser(r.user);
      }
      if (r.needsCode) {
        setCode("");
        setNotice(`Te enviamos un código a ${email}.`);
        setMode((m) => (m === "forgot" ? "reset" : m === "signup" ? "verify" : m));
      }
    },
    onError: (e) => setError(String(e)),
  });
  const busy = run.isPending;
  const go = (m: Mode) => { setMode(m); setError(null); setNotice(null); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "signin") run.mutate(() => ipc.auth.emailSignIn(email, password));
    if (mode === "signup") run.mutate(() => ipc.auth.emailSignUp(email, password, name || undefined));
    if (mode === "verify") run.mutate(() => ipc.auth.verifyCode(code));
    if (mode === "forgot") run.mutate(() => ipc.auth.resetStart(email));
    if (mode === "reset") run.mutate(() => ipc.auth.verifyCode(code, password));
  };
  const continueAsGuest = async () => {
    await dbAccounts.upsert({ id: GUEST_ID, kind: "guest", name: "Invitado" });
    setGuest(true);
  };

  const title = { signin: "Inicia sesión", signup: "Crea tu cuenta", verify: "Verifica tu correo", forgot: "Recupera tu contraseña", reset: "Nueva contraseña" }[mode];
  const cta = { signin: "Iniciar sesión", signup: "Crear cuenta", verify: "Verificar", forgot: "Enviar código", reset: "Cambiar contraseña" }[mode];
  const showProviders = mode === "signin" || mode === "signup";

  return (
    <Frame>
      <div className="w-[340px] flex flex-col items-center">
        <img src={LOGO} alt="" className="w-14 h-auto mb-5" draggable={false} />
        <h1 className="text-lg font-semibold text-platinum">{title}</h1>
        <p className="text-xs text-muted mt-1 mb-6 text-center">
          {mode === "verify" || mode === "reset" ? notice ?? "Revisa tu correo." : "Tus proveedores se guardan en tu cuenta de Nexo Unity."}
        </p>

        {showProviders && (
          <>
            <div className="w-full flex flex-col gap-2">
              {([
                ["github", "GitHub", <Github key="g" size={15} />],
                ["google", "Google", <GoogleMark key="go" />],
                ["microsoft", "Microsoft", <MicrosoftMark key="m" />],
              ] as [OAuthProvider, string, ReactNode][]).map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  disabled={busy}
                  onClick={() => run.mutate(() => ipc.auth.oauth(id))}
                  className="w-full h-10 rounded-md flex items-center justify-center gap-2.5 text-[13px] text-platinum hover:bg-white/[0.06] disabled:opacity-50 transition-colors"
                  style={{ background: "#0B0B0B", border: "1px solid rgba(255,255,255,0.12)" }}
                >
                  {icon}
                  Continuar con {label}
                </button>
              ))}
            </div>
            <div className="w-full flex items-center gap-3 my-5">
              <div className="flex-1 h-px bg-white/[0.08]" />
              <span className="text-2xs text-muted">o con tu correo</span>
              <div className="flex-1 h-px bg-white/[0.08]" />
            </div>
          </>
        )}

        <form onSubmit={submit} className="w-full flex flex-col gap-2">
          {mode === "signup" && <Field value={name} onChange={setName} placeholder="Nombre (opcional)" autoComplete="name" />}
          {(mode === "signin" || mode === "signup" || mode === "forgot") && (
            <Field value={email} onChange={setEmail} placeholder="correo@ejemplo.com" type="email" autoComplete="email" required />
          )}
          {(mode === "verify" || mode === "reset") && (
            <Field value={code} onChange={setCode} placeholder="Código de 6 dígitos" inputMode="numeric" autoComplete="one-time-code" required />
          )}
          {(mode === "signin" || mode === "signup" || mode === "reset") && (
            <Field
              value={password}
              onChange={setPassword}
              placeholder={mode === "reset" ? "Nueva contraseña" : "Contraseña"}
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
            />
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full h-10 mt-1 rounded-md text-[13px] font-medium flex items-center justify-center gap-2 disabled:opacity-60"
            style={{ background: "#F2F2F2", color: "#000" }}
          >
            {busy && <Loader2 size={14} className="animate-spin" />}
            {cta}
          </button>
        </form>

        {error && <p className="text-2xs mt-3 text-center" style={{ color: "#EF4444" }}>{error}</p>}

        <div className="flex items-center justify-center gap-3 mt-4 text-2xs text-muted">
          {mode === "signin" && (
            <>
              <LinkBtn onClick={() => go("forgot")}>¿Olvidaste tu contraseña?</LinkBtn>
              <span>·</span>
              <LinkBtn onClick={() => go("signup")}>Crear cuenta</LinkBtn>
            </>
          )}
          {mode === "signup" && <LinkBtn onClick={() => go("signin")}>Ya tengo cuenta</LinkBtn>}
          {mode === "verify" && (
            <LinkBtn onClick={() => run.mutate(() => ipc.auth.resendCode())}>Reenviar código</LinkBtn>
          )}
          {(mode === "verify" || mode === "forgot" || mode === "reset") && (
            <LinkBtn onClick={() => go("signin")}>Volver</LinkBtn>
          )}
        </div>

        {showProviders && (
          <button
            onClick={continueAsGuest}
            disabled={busy}
            className="mt-6 text-2xs text-muted hover:text-chrome disabled:opacity-40"
          >
            Continuar como invitado · los datos se quedan en este Mac
          </button>
        )}
      </div>
    </Frame>
  );
}

function Field({
  value, onChange, ...rest
}: { value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <input
      {...rest}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full h-10 px-3 rounded-md text-[13px] text-platinum placeholder:text-muted outline-none focus:border-white/30"
      style={{ background: "#070707", border: "1px solid rgba(255,255,255,0.12)" }}
    />
  );
}

function LinkBtn({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="hover:text-chrome underline-offset-2 hover:underline">
      {children}
    </button>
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
    <svg width="15" height="15" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function MicrosoftMark() {
  return (
    <svg width="14" height="14" viewBox="0 0 22 22" aria-hidden>
      <path fill="#F25022" d="M0 0h10v10H0z" />
      <path fill="#7FBA00" d="M12 0h10v10H12z" />
      <path fill="#00A4EF" d="M0 12h10v10H0z" />
      <path fill="#FFB900" d="M12 12h10v10H12z" />
    </svg>
  );
}
