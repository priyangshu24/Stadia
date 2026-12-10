"use client";
export class ApiError extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }

/** Same-origin API call; adds this device's registration headers when present. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; device?: { code: string; secret: string } | null } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.device) { headers["X-Device-Code"] = init.device.code; headers["X-Device-Secret"] = init.device.secret; }
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, { method: init.method ?? (init.body === undefined ? "GET" : "POST"), headers, body: init.body === undefined ? undefined : JSON.stringify(init.body), credentials: "same-origin", cache: "no-store" });
  } catch { throw new ApiError(0, "OFFLINE", "No connection to STADIA. Entry can't be verified offline — do not admit."); }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.error?.code ?? "ERROR", body?.error?.message ?? `Error ${res.status}`);
  return body as T;
}

const KEY = "stadia.scanner.device";
export const deviceStore = {
  get(): { code: string; secret: string } | null { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } },
  set(d: { code: string; secret: string }) { localStorage.setItem(KEY, JSON.stringify(d)); },
  clear() { localStorage.removeItem(KEY); },
};
