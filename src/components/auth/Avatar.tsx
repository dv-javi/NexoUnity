import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ipc } from "@/lib/ipc";
import { cn } from "@/lib/utils";
import type { AuthUser } from "@/types";

/** The user's picture (fetched by the backend), or their initial when there is none. */
export function Avatar({ user, className }: { user: AuthUser | null; className?: string }) {
  const [broken, setBroken] = useState(false);
  const { data: src } = useQuery({
    queryKey: ["auth", "avatar", user?.avatar],
    queryFn: () => ipc.auth.avatar(user!.avatar!),
    enabled: !!user?.avatar,
    staleTime: Infinity,
  });
  const initial = (user?.name ?? user?.email ?? "").trim().charAt(0).toUpperCase();
  return (
    <span className={cn("rounded-full overflow-hidden bg-white/[0.08] flex items-center justify-center flex-shrink-0", className)}>
      {src && !broken ? (
        <img src={src} alt="" draggable={false} onError={() => setBroken(true)} className="w-full h-full object-cover" />
      ) : initial ? (
        <span className="text-[0.55em] font-medium text-chrome">{initial}</span>
      ) : (
        <svg width="45%" height="45%" viewBox="0 0 10 10" fill="none" aria-hidden>
          <circle cx="5" cy="3.5" r="2" fill="rgba(255,255,255,0.35)" />
          <path d="M1 9.5c0-2.2 1.8-4 4-4s4 1.8 4 4" stroke="rgba(255,255,255,0.35)" strokeWidth="1" fill="none" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}
