import 'server-only';
import type { KycRow, UserRow } from './db/schema';
import { fileUrl } from './files';

export function toPublicKyc(k: KycRow, user?: Pick<UserRow, 'role' | 'email' | 'name'>) {
  return {
    kycId: k.id,
    userId: k.userId,
    userRole: user?.role ?? '',
    userEmail: user?.email,
    userName: user?.name,
    status: k.status,
    firstName: k.firstName,
    lastName: k.lastName,
    dateOfBirth: k.dateOfBirth,
    country: k.country,
    address: k.address,
    documentType: k.documentType,
    documentFrontUrl: k.documentFrontFileId ? fileUrl(k.documentFrontFileId) : '',
    documentBackUrl: k.documentBackFileId ? fileUrl(k.documentBackFileId) : '',
    selfieUrl: k.selfieFileId ? fileUrl(k.selfieFileId) : '',
    proofOfAddressUrl: k.proofOfAddressFileId ? fileUrl(k.proofOfAddressFileId) : '',
    adminNotes: k.adminNotes,
    reviewedAt: k.reviewedAt?.toISOString() ?? null,
    createdAt: k.createdAt.toISOString(),
  };
}
