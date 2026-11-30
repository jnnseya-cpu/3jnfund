
// This file can be simplified or removed, but we'll keep it as an index
// for auth-related hooks to maintain consistent import paths.

// Provides a `useAuth` hook
import { useAuth, AuthProvider } from './auth/use-auth';

// Provides a `useUser` hook
import { useUser } from './auth/use-user';

// The main provider component
import {
  FirebaseClientProvider,
} from './client-provider';

// These are no longer needed but kept for compatibility if anything still imports them.
const initializeFirebase = () => {};
const useFirebase = () => {};
const useFirestore = () => null;
const useFirebaseApp = () => {};


export {
  initializeFirebase,
  useAuth,
  useUser,
  FirebaseClientProvider,
  useFirebase,
  useFirebaseApp,
  useFirestore,
  AuthProvider
};
