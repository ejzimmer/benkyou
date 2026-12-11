import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  CardSyncProvider,
  useCardSync,
} from '../../features/cardSync/CardSyncContext';
import { getFirestoreDb, getFirebaseStorage } from '../firebase';
import { SyncConflictModal } from './SyncConflictModal';
import { readLastSyncedAt, runFullSync, runPushOnly } from './runSync';
import {
  clearSyncLog,
  getSyncLogEntries,
  subscribeSyncLog,
  syncLog,
  type SyncLogEntry,
} from './syncLog';
import { clearSessionEdits } from './sessionEdits';
import { pushSessionEditsNow } from '../../services/decks';
import { useIdleSync } from './useIdleSync';
import type {
  SyncConflict,
  SyncConflictChoice,
  SyncProgress,
} from './syncTypes';

export type SyncPhase = 'idle' | 'running' | 'conflict';

const IDLE_SYNC_TIMEOUT_MS = 5 * 60 * 1000;
const PROGRESS_RENDER_INTERVAL_MS = 100;

type SyncState = {
  syncing: boolean;
  syncPhase: SyncPhase;
  /** Which kind of data the running sync is on, and how far through it. */
  syncProgress: SyncProgress | null;
  syncLog: readonly SyncLogEntry[];
  lastError: string | null;
  lastSyncedAt: number | null;
  /** Two-way merge sync: pulls remote changes and pushes local ones, with conflict resolution. */
  syncNow: () => Promise<void>;
  /** Push-only: uploads local changes without pulling or resolving conflicts. */
  pushNow: () => Promise<void>;
  /** Force-pushes just the cards edited/created this session, no merge. */
  syncEditsNow: () => Promise<void>;
  conflictActive: boolean;
  /**
   * Bumped once a sync that hit at least one conflict has settled. A review
   * session watches this to reload its queue with the resolved data — the
   * card/scheduling row it's holding may have just been overwritten.
   */
  conflictResolutionVersion: number;
};

const Ctx = createContext<SyncState | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  return (
    <CardSyncProvider>
      <OldSyncProvider>{children}</OldSyncProvider>
    </CardSyncProvider>
  );
}

/** Runs the old sync until this device has moved to the new card sync, then
 *  passes every sync request on to the new one. */
function OldSyncProvider({ children }: { children: ReactNode }) {
  const { user, offlineOnly } = useAuth();
  const cardSync = useCardSync();
  const usesCardSync =
    cardSync.moveState.status === 'moving' ||
    cardSync.moveState.status === 'moved';
  const [syncing, setSyncing] = useState(false);
  const [syncPhase, setSyncPhase] = useState<SyncPhase>('idle');
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [activeConflict, setActiveConflict] = useState<SyncConflict | null>(
    null,
  );
  const [syncLogEntries, setSyncLogEntries] = useState<readonly SyncLogEntry[]>(
    () => getSyncLogEntries(),
  );
  const conflictNumberRef = useRef(0);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const latestProgressRef = useRef<SyncProgress | null>(null);
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Media sync can report thousands of steps in a burst, so renders are
  // throttled to the latest value every PROGRESS_RENDER_INTERVAL_MS.
  const reportProgress = useCallback((progress: SyncProgress) => {
    latestProgressRef.current = progress;
    if (progressTimerRef.current) return;
    progressTimerRef.current = setTimeout(() => {
      progressTimerRef.current = null;
      setSyncProgress(latestProgressRef.current);
    }, PROGRESS_RENDER_INTERVAL_MS);
  }, []);

  const clearProgress = useCallback(() => {
    if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
    progressTimerRef.current = null;
    latestProgressRef.current = null;
    setSyncProgress(null);
  }, []);

  useEffect(() => clearProgress, [clearProgress]);
  const [conflictResolutionVersion, setConflictResolutionVersion] = useState(0);

  useEffect(() => {
    setLastSyncedAt(readLastSyncedAt());
    return subscribeSyncLog(() => setSyncLogEntries(getSyncLogEntries()));
  }, []);

  const resolveRef = useRef<((choice: SyncConflictChoice) => void) | null>(
    null,
  );
  const applyAllChoiceRef = useRef<SyncConflictChoice | null>(null);

  const onConflict = useCallback((conflict: SyncConflict) => {
    const preset = applyAllChoiceRef.current;
    if (preset) {
      syncLog('bulk conflict choice', {
        choice: preset,
        entityType: conflict.entityType,
        entityId: conflict.entityId,
      });
      return Promise.resolve(preset);
    }
    return new Promise<SyncConflictChoice>((resolve) => {
      syncLog('waiting for user conflict choice', {
        entityType: conflict.entityType,
        entityId: conflict.entityId,
      });
      conflictNumberRef.current += 1;
      resolveRef.current = resolve;
      setActiveConflict(conflict);
      setSyncPhase('conflict');
      setSyncing(false);
    });
  }, []);

  const handleConflictChoice = useCallback(
    (choice: SyncConflictChoice, applyToAllRemaining: boolean) => {
      if (applyToAllRemaining) {
        applyAllChoiceRef.current = choice;
        syncLog('user chose apply to all remaining conflicts', { choice });
      } else {
        syncLog('user resolved conflict', { choice });
      }
      setActiveConflict(null);
      setSyncPhase('running');
      setSyncing(true);
      resolveRef.current?.(choice);
      resolveRef.current = null;
    },
    [],
  );

  // Shared across syncNow/pushNow/syncEditsNow so they can't run concurrently
  // against Firestore — calling one while another is already in flight just
  // joins it.
  const operationInFlightRef = useRef<Promise<void> | null>(null);

  const syncNow = useCallback(async () => {
    if (offlineOnly || !user) {
      syncLog('sync skipped', { offlineOnly, hasUser: Boolean(user) });
      return;
    }
    if (operationInFlightRef.current) {
      syncLog('sync already in flight — joining existing run');
      return operationInFlightRef.current;
    }

    const run = (async () => {
      clearSyncLog();
      syncLog('syncNow invoked', { uid: user.uid });
      const fs = getFirestoreDb();
      const storage = getFirebaseStorage();
      if (!fs || !storage) {
        syncLog('sync aborted: Firebase not ready', {
          hasFirestore: Boolean(fs),
          hasStorage: Boolean(storage),
        });
        return;
      }
      setSyncing(true);
      setSyncPhase('running');
      setLastError(null);
      conflictNumberRef.current = 0;
      applyAllChoiceRef.current = null;
      try {
        await runFullSync({
          fs,
          storage,
          uid: user.uid,
          onConflict,
          onProgress: reportProgress,
        });
        setLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
        // A full sync pushes every local-only/local-newer card, so nothing
        // this session edited is still pending afterward.
        clearSessionEdits();
        syncLog('syncNow finished OK');
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        syncLog('syncNow failed', { error: msg });
        setLastError(msg);
        throw e;
      } finally {
        const hadConflict = conflictNumberRef.current > 0;
        clearProgress();
        setSyncing(false);
        setSyncPhase('idle');
        setActiveConflict(null);
        conflictNumberRef.current = 0;
        // Conflict resolution can overwrite the card/scheduling row an active
        // review session is holding — bump so it knows to reload its queue.
        if (hadConflict) setConflictResolutionVersion((v) => v + 1);
      }
    })();

    operationInFlightRef.current = run.finally(() => {
      operationInFlightRef.current = null;
    });
    return operationInFlightRef.current;
  }, [offlineOnly, user, onConflict, reportProgress, clearProgress]);

  // Kick off a full sync after 5 minutes with no input activity, so devices
  // stay roughly in step even if the user never presses the sync button.
  useIdleSync(
    !offlineOnly && Boolean(user) && !usesCardSync,
    useCallback(() => {
      syncLog('idle sync triggered');
      syncNow().catch(() => {
        // Failure is already recorded on lastError by syncNow itself;
        // nothing else is listening for this background attempt.
      });
    }, [syncNow]),
    IDLE_SYNC_TIMEOUT_MS,
  );

  const pushNow = useCallback(async () => {
    if (offlineOnly || !user) {
      syncLog('push skipped', { offlineOnly, hasUser: Boolean(user) });
      return;
    }
    if (operationInFlightRef.current) {
      syncLog('push already in flight — joining existing run');
      return operationInFlightRef.current;
    }

    const run = (async () => {
      clearSyncLog();
      syncLog('pushNow invoked', { uid: user.uid });
      const fs = getFirestoreDb();
      const storage = getFirebaseStorage();
      if (!fs || !storage) {
        syncLog('push aborted: Firebase not ready', {
          hasFirestore: Boolean(fs),
          hasStorage: Boolean(storage),
        });
        return;
      }
      setSyncing(true);
      setSyncPhase('running');
      setLastError(null);
      try {
        await runPushOnly(fs, storage, user.uid, reportProgress);
        // Push-only uploads every local-only/local-newer card too, so
        // nothing this session edited is still pending afterward.
        clearSessionEdits();
        syncLog('pushNow finished OK');
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        syncLog('pushNow failed', { error: msg });
        setLastError(msg);
        throw e;
      } finally {
        clearProgress();
        setSyncing(false);
        setSyncPhase('idle');
      }
    })();

    operationInFlightRef.current = run.finally(() => {
      operationInFlightRef.current = null;
    });
    return operationInFlightRef.current;
  }, [offlineOnly, user, reportProgress, clearProgress]);

  const syncEditsNow = useCallback(async () => {
    if (offlineOnly || !user) {
      syncLog('sync edits skipped', { offlineOnly, hasUser: Boolean(user) });
      return;
    }
    if (operationInFlightRef.current) {
      syncLog('sync edits already in flight — joining existing run');
      return operationInFlightRef.current;
    }

    const run = (async () => {
      clearSyncLog();
      syncLog('syncEditsNow invoked', { uid: user.uid });
      const fs = getFirestoreDb();
      const storage = getFirebaseStorage();
      if (!fs || !storage) {
        syncLog('sync edits aborted: Firebase not ready', {
          hasFirestore: Boolean(fs),
          hasStorage: Boolean(storage),
        });
        return;
      }
      setSyncing(true);
      setSyncPhase('running');
      setLastError(null);
      try {
        reportProgress({ stage: 'upload', fraction: null });
        // pushSessionEditsNow clears the specific cards it pushed itself,
        // once it's confirmed they actually went out.
        await pushSessionEditsNow(user);
        syncLog('syncEditsNow finished OK');
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        syncLog('syncEditsNow failed', { error: msg });
        setLastError(msg);
        throw e;
      } finally {
        clearProgress();
        setSyncing(false);
        setSyncPhase('idle');
      }
    })();

    operationInFlightRef.current = run.finally(() => {
      operationInFlightRef.current = null;
    });
    return operationInFlightRef.current;
  }, [offlineOnly, user, reportProgress, clearProgress]);

  const value = useMemo<SyncState>(() => {
    if (usesCardSync) {
      return {
        syncing: false,
        syncPhase: 'idle',
        syncProgress: null,
        syncLog: syncLogEntries,
        lastError: null,
        lastSyncedAt,
        syncNow: cardSync.syncCardsNow,
        pushNow: cardSync.syncCardsNow,
        syncEditsNow: cardSync.syncCardsNow,
        conflictActive: false,
        conflictResolutionVersion: cardSync.conflictResolutionVersion,
      };
    }
    return {
      syncing,
      syncPhase,
      syncProgress,
      syncLog: syncLogEntries,
      lastError,
      lastSyncedAt,
      syncNow,
      pushNow,
      syncEditsNow,
      conflictActive: activeConflict != null,
      conflictResolutionVersion,
    };
  }, [
    usesCardSync,
    cardSync.syncCardsNow,
    cardSync.conflictResolutionVersion,
    syncing,
    syncPhase,
    syncProgress,
    syncLogEntries,
    lastError,
    lastSyncedAt,
    syncNow,
    pushNow,
    syncEditsNow,
    activeConflict,
    conflictResolutionVersion,
  ]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {activeConflict && (
        <SyncConflictModal
          conflict={activeConflict}
          onChoose={handleConflictChoice}
        />
      )}
    </Ctx.Provider>
  );
}

export function useSync(): SyncState {
  const v = useContext(Ctx);
  if (!v) throw new Error('SyncProvider missing');
  return v;
}
