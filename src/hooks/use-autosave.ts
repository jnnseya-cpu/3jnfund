
'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useFirestore, useUser } from '@/firebase';
import { PersistenceEngine } from '@/lib/persistence/autosave';
import { debounce } from 'lodash';

/**
 * @fileOverview Institutional Autosave Controller.
 * Enforces the 5-second persistence protocol for all technical and financial nodes.
 */

export type AutosaveStatus = 'idle' | 'saving' | 'synced' | 'error';

export function useAutosave(config: {
  collection: string;
  docId?: string;
  onSave?: () => void;
  debounceMs?: number;
}) {
  const db = useFirestore();
  const user = useUser();
  const [status, setStatus] = useState<AutosaveStatus>('idle');
  const lastSavedData = useRef<string>('');

  /**
   * Core Persistence Logic
   */
  const performSave = async (data: any, summary?: string) => {
    if (!db || !user?.id || !config.docId) return;

    // Prevent redundant saves of identical telemetry
    const stringified = JSON.stringify(data);
    if (stringified === lastSavedData.current && !summary) return;

    setStatus('saving');
    try {
      await PersistenceEngine.autosave(db, {
        uid: user.id,
        collection: config.collection,
        docId: config.docId,
        data,
        changeSummary: summary
      });
      lastSavedData.current = stringified;
      setStatus('synced');
      config.onSave?.();
    } catch (error) {
      console.error('OS_AUTOSAVE_FAULT:', error);
      setStatus('error');
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const debouncedSave = useCallback(
    debounce((data: any) => performSave(data), config.debounceMs || 5000),
    [db, user, config.docId, config.collection]
  );

  /**
   * Force Save Node: Used for AI generations and before page exit.
   */
  const forceSave = async (data: any, summary?: string) => {
    debouncedSave.cancel();
    await performSave(data, summary);
  };

  /**
   * Institutional Exit Protocol: Attempt to sync memory before node dissociation.
   */
  useEffect(() => {
    const handleBeforeUnload = () => {
      debouncedSave.flush();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      debouncedSave.cancel();
    };
  }, [debouncedSave]);

  return {
    debouncedSave,
    forceSave,
    status,
    isSaving: status === 'saving',
    isSynced: status === 'synced'
  };
}
