import { useCallback, useEffect, useRef } from 'react';
import type { NavigationAction } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { HistoryEntry } from '../components/DrawingCanvas';
import { serializeDrawingHistory } from '../utils/drawingPersistence';

interface UseDebouncedDrawingSaveOptions<T = HistoryEntry> {
  storageKey: string;
  debounceMs?: number;
  serialize?: (history: T[]) => string;
  onError?: (error: unknown) => void;
  onSuccess?: () => void;
}

interface UseDebouncedDrawingSaveResult<T = HistoryEntry> {
  scheduleSave: (history: T[], keyOverride?: string) => void;
  flushPendingSave: () => Promise<void>;
}

export const DEFAULT_DRAWING_SAVE_DEBOUNCE_MS = 250;

export const useDebouncedDrawingSave = <T = HistoryEntry>({
  storageKey,
  debounceMs = DEFAULT_DRAWING_SAVE_DEBOUNCE_MS,
  serialize = serializeDrawingHistory as (history: T[]) => string,
  onError,
  onSuccess,
}: UseDebouncedDrawingSaveOptions<T>): UseDebouncedDrawingSaveResult<T> => {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ storageKey: string; history: T[] } | null>(null);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const mountedRef = useRef(true);
  const callbacksRef = useRef({ onError, onSuccess, serialize });
  callbacksRef.current = { onError, onSuccess, serialize };

  const clearPendingTimer = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const persistHistory = useCallback(async (targetKey: string, history: T[]) => {
    writeQueueRef.current = writeQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        try {
          if (history.length > 0) {
            await AsyncStorage.setItem(targetKey, callbacksRef.current.serialize(history));
            if (mountedRef.current) callbacksRef.current.onSuccess?.();
            return;
          }

          await AsyncStorage.removeItem(targetKey);
          if (mountedRef.current) callbacksRef.current.onSuccess?.();
        } catch (error) {
          if (mountedRef.current) callbacksRef.current.onError?.(error);
        }
      });

    await writeQueueRef.current;
  }, []);

  const flushPendingSave = useCallback(async () => {
    clearPendingTimer();

    if (!pendingRef.current) {
      return;
    }

    const { storageKey: targetKey, history: historyToPersist } = pendingRef.current;
    pendingRef.current = null;
    await persistHistory(targetKey, historyToPersist);
  }, [clearPendingTimer, persistHistory]);

  const scheduleSave = useCallback(
    (history: T[], keyOverride?: string) => {
      pendingRef.current = { storageKey: keyOverride ?? storageKey, history };
      clearPendingTimer();
      timeoutRef.current = setTimeout(() => {
        void flushPendingSave();
      }, debounceMs);
    },
    [clearPendingTimer, debounceMs, flushPendingSave, storageKey],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void flushPendingSave();
    };
  }, [flushPendingSave]);

  return {
    scheduleSave,
    flushPendingSave,
  };
};

interface SaveOnExitNavigation {
  addListener: (
    event: 'beforeRemove',
    callback: (e: { preventDefault: () => void; data: { action: NavigationAction } }) => void,
  ) => () => void;
  dispatch: (action: NavigationAction) => void;
}

export const useSaveOnExit = (
  navigation: SaveOnExitNavigation,
  flushLatestHistory: () => Promise<void>,
): void => {
  const allowNextBeforeRemoveRef = useRef(false);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', async (e) => {
      if (allowNextBeforeRemoveRef.current) {
        allowNextBeforeRemoveRef.current = false;
        return;
      }

      e.preventDefault();
      await flushLatestHistory();
      allowNextBeforeRemoveRef.current = true;
      navigation.dispatch(e.data.action);
    });
    return unsubscribe;
  }, [flushLatestHistory, navigation]);
};
