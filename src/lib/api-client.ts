
// frontend/src/lib/api-client.ts
"use client";

import { getAuth } from "firebase/auth";
import { app } from "@/firebase/config";

/**
 * @fileOverview Institutional API Client V33 (Hardened).
 * Instrumented with high-fidelity error telemetry nodes.
 */

const getApiBaseUrl = () => {
    if (process.env.NEXT_PUBLIC_BACKEND_URL) return process.env.NEXT_PUBLIC_BACKEND_URL + "/api/v1";
    return "/api/v1";
};

const API_BASE_URL = getApiBaseUrl();

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiRequestOptions {
  method?: HttpMethod;
  headers?: Record<string, string>;
  body?: any;
  auth?: boolean;
}

export async function apiRequest<T = unknown>(
  path: string,
  { method = "GET", headers = {}, body, auth = true }: ApiRequestOptions = {}
): Promise<T> {
  const url = `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

  const finalHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...headers,
  };

  // 1. Authorization Ingestion Node
  if (auth) {
    const authInstance = getAuth(app);
    const firebaseUser = authInstance.currentUser;
    
    // In Sandbox mode, we use the local identity node
    const sandboxUserStr = typeof window !== 'undefined' ? localStorage.getItem('appUser') : null;
    
    if (firebaseUser) {
      const idToken = await firebaseUser.getIdToken();
      finalHeaders["Authorization"] = `Bearer ${idToken}`;
    } else if (sandboxUserStr) {
      try {
        const sandboxUser = JSON.parse(sandboxUserStr);
        // Pass the sandbox UID in a special header for the harmonized middleware
        finalHeaders["X-Sandbox-Node-ID"] = sandboxUser.uid || sandboxUser.id;
      } catch (e) {}
    }
  }

  try {
    const res = await fetch(url, {
      method,
      headers: finalHeaders,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include',
    });

    if (!res.ok) {
      let structuredError = {
          code: `HTTP_${res.status}`,
          message: `Internal OS Transit Fault (Status: ${res.status}).`,
          actionRequired: 'Synchronize node and retry.'
      };

      try {
        const errJson = await res.json();
        if (errJson.code && errJson.message) {
          structuredError = errJson;
        } else if (errJson.error) {
            structuredError.message = errJson.error;
        }
      } catch { }

      const error = new Error(structuredError.message);
      (error as any).code = structuredError.code;
      (error as any).actionRequired = structuredError.actionRequired;
      (error as any).status = res.status;
      throw error;
    }

    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  } catch (error: any) {
      if (error.status) throw error; // Re-throw structured errors
      
      console.error("OS_NETWORK_FAULT:", error);
      throw new Error(`Intelligence Layer Node Unreachable: ${error.message}`);
  }
}

export const fetcher = (path: string) => apiRequest(path);
