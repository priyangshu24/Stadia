import "server-only";
import { cookies } from "next/headers";
import type { ApiErrorBody } from "@stadia/shared";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: ApiErrorBody["error"] };

/** Server-side GET to the API, forwarding the visitor's session cookie. Never cached (live data). */
export async function apiGet<T>(path: string): Promise<ApiResult<T>> {
  const jar = await cookies();
  const session = jar.get("stadia_session")?.value;
  try {
    const res = await fetch(`${API_URL}/api/v1${path}`, { cache: "no-store", headers: session ? { cookie: `stadia_session=${session}` } : {} });
    const body = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, status: res.status, error: body?.error ?? { code: "INTERNAL", message: `API error ${res.status}` } };
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, status: 503, error: { code: "UNAVAILABLE", message: "The booking service is not reachable right now." } };
  }
}
