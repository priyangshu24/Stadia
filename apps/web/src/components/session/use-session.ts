"use client";
import { useCallback, useEffect, useState } from "react";
import type { Role } from "@stadia/shared";
import { api } from "@/lib/api-client";

export interface SessionUser { id: string; email: string; name: string; role: Role }
const EVT = "stadia:session";

/** Current signed-in user (or null). Refreshes when any component announces a sign-in/out. */
export function useSession() {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  const load = useCallback(() => { api<{ user: SessionUser | null }>("/auth/session").then((r) => setUser(r.user), () => setUser(null)); }, []);
  useEffect(() => { load(); window.addEventListener(EVT, load); return () => window.removeEventListener(EVT, load); }, [load]);
  return { user, loading: user === undefined };
}
export const announceSessionChange = () => window.dispatchEvent(new Event(EVT));
