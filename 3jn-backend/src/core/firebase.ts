
import * as admin from "firebase-admin";
import { NodeGuard } from "./node-guard";

/**
 * @fileOverview Hardened Firebase Admin Initialization (Multi-Env).
 * Parameters are ingested from environment nodes.
 */
if (!admin.apps.length) {
  try {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCP_PROJECT_ID;
    const serviceAccountVar = process.env.FIREBASE_SERVICE_ACCOUNT;
    
    if (!projectId) {
        throw new Error("CRITICAL: FIREBASE_PROJECT_ID not defined in environment.");
    }

    NodeGuard.validateFirebaseProject(projectId);

    let config: admin.AppOptions = {
      projectId: projectId,
    };

    if (serviceAccountVar) {
      try {
        const serviceAccount = JSON.parse(serviceAccountVar);
        config.credential = admin.credential.cert(serviceAccount);
      } catch (e) {
        console.warn("OS_CONFIG: FIREBASE_SERVICE_ACCOUNT found but not a valid JSON string. Defaulting to application default.");
      }
    }

    admin.initializeApp(config);
    console.log(`✅ Intelligence OS synchronized with environment: ${NodeGuard.getEnvironment().toUpperCase()}`);
    console.log(`🚀 Node: ${projectId}`);
  } catch (error) {
    console.error("CRITICAL: Failed to initialize Intelligence Layer SDK", error);
    process.exit(1);
  }
}

export const adminAuth = admin.auth();
export const adminDb = admin.firestore();
export const adminStorage = admin.storage();
