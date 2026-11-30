
'use client';
import React, { useState, useEffect, useContext, createContext } from 'react';
import { initializeFirebase } from '@/firebase';
import { AuthProvider } from './auth/use-auth';
import { firebaseConfig } from '@/firebase/config';

import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore, enableNetwork } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import type { FirebaseApp } from 'firebase/app';
import { Loader2 } from 'lucide-react';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Terminal } from 'lucide-react';

/**
 * @fileOverview Institutional Firebase Service Provider.
 * Initializes the Intelligence OS binary and data nodes.
 */

interface FirebaseServices {
  firebaseApp: FirebaseApp;
  firestore: Firestore;
  auth: Auth;
  storage: FirebaseStorage;
}

const FirebaseContext = createContext<FirebaseServices | null>(null);

export function FirebaseClientProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [services, setServices] = useState<FirebaseServices | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient && !services && !error) {
      if (!firebaseConfig.apiKey) {
        const errorMessage = "CRITICAL: Firebase API Key missing. OS Infrastructure offline.";
        console.error(errorMessage);
        setError(errorMessage);
        return;
      }

      const initializeAndConnect = async () => {
          try {
            const { firebaseApp } = initializeFirebase();
            const auth = getAuth(firebaseApp);
            const firestore = getFirestore(firebaseApp);
            const storage = getStorage(firebaseApp);
            
            await enableNetwork(firestore);

            setServices({ firebaseApp, firestore, auth, storage });
          } catch (e: any) {
            console.error("OS_INIT_FAULT:", e);
            setError(e.message);
          }
      };

      initializeAndConnect();
    }
  }, [isClient, services, error]);

  if (!isClient) return null;

  if (error) {
    return (
      <div className="flex h-screen w-full items-center justify-center p-4 bg-slate-950">
        <Alert variant="destructive" className="max-w-lg rounded-none border-2">
          <Terminal className="h-4 w-4" />
          <AlertTitle className="font-black uppercase">Infrastructure Error</AlertTitle>
          <AlertDescription className="text-xs uppercase font-bold opacity-70 mt-2">
            Could not initialize OS nodes. Check parameters.
            <pre className="mt-4 rounded-none bg-black/20 p-2 text-[10px] font-mono">
              {error}
            </pre>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!services) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-slate-950 space-y-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary animate-pulse">Syncing OS Nodes...</span>
      </div>
    );
  }

  return (
    <FirebaseContext.Provider value={services}>
      <AuthProvider>{children}</AuthProvider>
    </FirebaseContext.Provider>
  );
}

export const useFirebase = () => {
    const context = useContext(FirebaseContext);
    if (!context) throw new Error("useFirebase must be used within a FirebaseClientProvider");
    return context;
};

export const useFirestore = (): Firestore => {
  const context = useContext(FirebaseContext);
  if (!context) throw new Error("useFirestore must be used within a FirebaseClientProvider");
  return context.firestore;
};

export const useStorage = (): FirebaseStorage => {
    const context = useContext(FirebaseContext);
    if (!context) throw new Error("useStorage must be used within a FirebaseClientProvider");
    return context.storage;
};

export const useFirebaseApp = () => {
    const context = useContext(FirebaseContext);
    if (!context) throw new Error("useFirebaseApp must be used within a FirebaseClientProvider");
    return context.firebaseApp;
}
