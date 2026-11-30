
'use client';
import React from 'react';
import { AuthProvider } from './auth/use-auth';

// This is the simplified, top-level provider for auth.
// It no longer contains Firebase-specific logic.

export function FirebaseClientProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>{children}</AuthProvider>
  );
}

// These are now no-ops and can be removed if they are no longer used anywhere.
// Keeping them for now to prevent breaking any component that might still import them.
export const useFirebase = () => ({});
export const useFirestore = () => null;
export const useFirebaseApp = () => ({});
