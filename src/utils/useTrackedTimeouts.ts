import { useCallback, useEffect, useRef } from 'react';

export interface UseTrackedTimeoutsResult {
  queueTimeout: (callback: () => void, delay: number) => void;
  clearAllTimeouts: () => void;
}

export const useTrackedTimeouts = (): UseTrackedTimeoutsResult => {
  const timeoutIdsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const queueTimeout = useCallback((callback: () => void, delay: number) => {
    const timeoutId = setTimeout(() => {
      timeoutIdsRef.current = timeoutIdsRef.current.filter((id) => id !== timeoutId);
      callback();
    }, delay);

    timeoutIdsRef.current.push(timeoutId);
  }, []);

  const clearAllTimeouts = useCallback(() => {
    timeoutIdsRef.current.forEach((timeoutId) => clearTimeout(timeoutId));
    timeoutIdsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      timeoutIdsRef.current.forEach((timeoutId) => clearTimeout(timeoutId));
      timeoutIdsRef.current = [];
    };
  }, []);

  return {
    queueTimeout,
    clearAllTimeouts,
  };
};
