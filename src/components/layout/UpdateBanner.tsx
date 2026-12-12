import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, X } from "lucide-react";
import { ipc } from "@/lib/ipc";

/** Checks GitHub Releases on launch and every 6 h; offers a one-click install + relaunch. */
export function UpdateBanner() {
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: update } = useQuery({
    queryKey: ["updater", "check"],
    queryFn: () => ipc.updater.check(),
    refetchInterval: 6 * 60 * 60 * 1000,
    retry: false, // offline or no release yet: stay silent
  });

  if (!update || dismissed) return null;

  async function install() {
    setInstalling(true);
    setError(null);
    try {
      await ipc.updater.install(); // relaunches on success
    } catch (e) {
      setError(String(e));
      setInstalling(false);
    }
  }

  return (
    <div className="flex-shrink-0 flex items-center gap-3 px-4 h-9 border-b border-white/[0.08] bg-white/[0.04] text-xs text-silver">
      <Download className="w-3.5 h-3.5 text-white" />
      <span className="flex-1 truncate">
        {error
          ? `No se pudo actualizar: ${error}`
          : `Nexo Unity ${update.version} está disponible.`}
      </span>
      <button
        onClick={install}
        disabled={installing}
        className="h-6 px-3 rounded bg-white text-black font-medium disabled:opacity-60"
      >
        {installing ? "Instalando…" : "Actualizar y reiniciar"}
      </button>
      <button onClick={() => setDismissed(true)} aria-label="Cerrar" className="text-muted hover:text-white">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
