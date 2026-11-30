
'use client';
import React from 'react';
import { AuthProvider } from './auth/use-auth';

// This is a simplified provider that does not rely on live Firebase services.
// It allows the rest of the app to function without a real Firebase connection.

export function FirebaseClientProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>{children}</AuthProvider>
  );
}

// Mocked hooks to prevent errors in components that use them.
export const useFirebase = () => ({});
export const useFirestore = () => null;
export const useFirebaseApp = () => ({});
