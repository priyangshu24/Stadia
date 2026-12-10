"use client";
import type { ApiErrorBody } from "@stadia/shared";

export class ApiClientError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: { path: string; message: string }[]) { super(message); }
}

/** Browser call to the same-origin API. JSON in, JSON out; throws ApiClientError with the API's message. */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers: init.body === undefined ? {} : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: "same-origin",
    });
  } catch { throw new ApiClientError(0, "NETWORK", "Can't reach STADIA. Check your connection and try again."); }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as (T & Partial<ApiErrorBody>) | null;
  if (!res.ok) { const e = body?.error; throw new ApiClientError(res.status, e?.code ?? "INTERNAL", e?.message ?? "Something went wrong", e?.details as never); }
  return body as T;
}
