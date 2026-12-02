import { hostTooLargeMessage, oversizeError } from "./upload-limit";
// Client for the app's own API (/api/v1). Authentication uses an httpOnly
// session cookie that the browser sends automatically.

const API_BASE_URL = "/api/v1";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiRequestOptions {
  method?: HttpMethod;
  headers?: Record<string, string>;
  body?: unknown;
  /** Kept for backwards compatibility; the session cookie is always sent. */
  auth?: boolean;
}

export class ApiRequestError extends Error {
  constructor(message: string, public status: number, public code?: string, public details?: any) {
    super(message);
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  { method = "GET", headers = {}, body }: ApiRequestOptions = {}
): Promise<T> {
  const url = `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const oversize = oversizeError(body);
  if (oversize) throw new ApiRequestError(oversize, 413, "TOO_LARGE");

  const res = await fetch(url, {
    method,
    credentials: "same-origin",
    headers: isForm ? headers : { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });

  if (!res.ok) {
    let message = `Request failed (${res.status}).`;
    let code: string | undefined;
    let details: unknown;
    try {
      const err = await res.json();
      if (err?.error) message = err.error;
      code = err?.code;
      details = err?.details;
    } catch {
      // Non-JSON error body.
      if (res.status === 413) message = hostTooLargeMessage();
    }
    throw new ApiRequestError(message, res.status, code, details);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const fetcher = <T = unknown>(path: string) => apiRequest<T>(path);
