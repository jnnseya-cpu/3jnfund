// frontend/src/lib/api-fallback-kyc.ts
import { apiRequest } from "./api-client";

export async function getFallbackKycStatus() {
  return apiRequest<any>("/kyc/fallback/status", { method: "GET" });
}

export async function startFallbackKyc() {
  return apiRequest<any>("/kyc/fallback/start", { method: "POST" });
}

export async function uploadFallbackKycDocs(id: string, payload: {
  bankDocumentUrl?: string;
  proofOfAddressUrl?: string;
}) {
  // apiRequest JSON-encodes the body itself.
  return apiRequest<any>(`/kyc/fallback/${id}/documents`, {
    method: "POST",
    body: payload,
  });
}
