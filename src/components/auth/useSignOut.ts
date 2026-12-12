import { useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/lib/ipc";
import { useAuthStore } from "@/stores/auth";

/** Signs out (Clerk session or guest) and drops cached account data; AuthGate then shows sign-in. */
export function useSignOut() {
  const qc = useQueryClient();
  const { user, setUser, setGuest } = useAuthStore();
  return async () => {
    if (user) await ipc.auth.signOut();
    setUser(null);
    setGuest(false);
    qc.removeQueries({ queryKey: ["auth"] });
    qc.removeQueries({ queryKey: ["account"] });
  };
}
