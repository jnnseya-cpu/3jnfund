import * as admin from "firebase-admin";

// This simplified initialization is more robust for App Hosting environments.
// It automatically discovers credentials and the project ID from the environment.
if (!admin.apps.length) {
  admin.initializeApp();
}

export const adminAuth = admin.auth();
export const adminDb = admin.firestore();
