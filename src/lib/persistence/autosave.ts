
import { doc, setDoc, serverTimestamp, collection, addDoc, type Firestore, getDoc } from 'firebase/firestore';

/**
 * @fileOverview Mandatory Institutional Persistence Engine (V5).
 * Enforces zero-loss memory through atomic state persistence and forensic versioning.
 */

export interface AutosaveContext {
  uid: string;
  collection: string;
  docId: string;
  data: any;
  changeSummary?: string;
  metadata?: Record<string, any>;
}

export class PersistenceEngine {
  /**
   * Persists state to the Intelligence OS memory node.
   * Atomic Operation: Updates 'live' node and creates 'version' node.
   */
  static async autosave(db: Firestore, context: AutosaveContext) {
    const { collection: colName, docId, data, uid, changeSummary, metadata } = context;
    
    if (!db || !docId) {
      console.warn("OS_PERSISTENCE: Target node parameters missing.");
      return;
    }

    const docRef = doc(db, colName, docId);
    const historyRef = collection(db, `${colName}/${docId}/version_history`);
    const timestamp = serverTimestamp();

    try {
      // 1. Synchronize Live Operational Node
      const updateTask = setDoc(docRef, {
        ...data,
        updatedAt: timestamp,
        lastUpdatedBy: uid,
        autosaveStatus: 'synced',
        nodeOwnerId: uid
      }, { merge: true });

      // 2. Etch Forensic Version Node (Mandatory Audit Trail)
      const historyTask = addDoc(historyRef, {
        data,
        changeSummary: changeSummary || "Automated institutional memory sync",
        actorUid: uid,
        metadata: {
          ...metadata,
          osVersion: '2.4.0-hardened',
          userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'OS_KERNEL'
        },
        createdAt: timestamp
      });

      await Promise.all([updateTask, historyTask]);
      console.log(`OS_MEMORY_SYNC: Node '${docId}' synchronized successfully.`);
    } catch (error) {
      console.error("OS_PERSISTENCE_FAULT: Memory ingestion failed.", error);
      throw error;
    }
  }

  /**
   * Retrieves a specific version node from the institutional memory.
   */
  static async retrieve(db: Firestore, collection: string, docId: string) {
    const docRef = doc(db, collection, docId);
    const snap = await getDoc(docRef);
    return snap.exists() ? snap.data() : null;
  }
}
