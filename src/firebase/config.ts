
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";

/**
 * @fileOverview Hardened Firebase Client Config (Multi-Env).
 * Parameters are ingested from environment variables.
 */

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID
};

// Initialize Firebase
let app: FirebaseApp;
const apps = getApps();

if (apps.length) {
  app = apps[0];
} else {
  if (!firebaseConfig.apiKey) {
    console.warn("OS_INFRASTRUCTURE: Firebase API Key missing. Running in detached mode.");
  }
  app = initializeApp(firebaseConfig);
}

export { app };
