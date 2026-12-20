import { Platform } from 'react-native';

export type PwaUpdateCheckStatus = 'unsupported' | 'up-to-date' | 'update-ready' | 'offline';

export interface PwaUpdateCheckResult {
  status: PwaUpdateCheckStatus;
}

const UPDATE_MESSAGE_TYPE = 'ACTIVATE_UPDATE';
const SERVICE_WORKER_URL = './sw.js';
const RELOAD_FALLBACK_MS = 1500;

export const isPwaUpdateSupported = (): boolean =>
  Platform.OS === 'web' &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  typeof navigator.serviceWorker?.register === 'function';

const getRegistration = async (): Promise<ServiceWorkerRegistration | null> => {
  if (!isPwaUpdateSupported()) return null;
  const existing =
    typeof navigator.serviceWorker.getRegistration === 'function'
      ? await navigator.serviceWorker.getRegistration()
      : undefined;
  if (existing) return existing;
  return navigator.serviceWorker.register(SERVICE_WORKER_URL, { updateViaCache: 'none' });
};

const waitForInstallingWorker = (worker: ServiceWorker): Promise<void> =>
  new Promise((resolve) => {
    if (
      worker.state === 'installed' ||
      worker.state === 'activated' ||
      worker.state === 'redundant'
    ) {
      resolve();
      return;
    }
    const handleStateChange = () => {
      if (
        worker.state === 'installed' ||
        worker.state === 'activated' ||
        worker.state === 'redundant'
      ) {
        worker.removeEventListener?.('statechange', handleStateChange);
        resolve();
      }
    };
    worker.addEventListener?.('statechange', handleStateChange);
  });

/** Returns true if a newer service worker release is already downloaded and waiting. */
export const hasWaitingPwaUpdate = async (): Promise<boolean> => {
  if (!isPwaUpdateSupported()) return false;
  try {
    const registration = await getRegistration();
    return Boolean(registration?.waiting);
  } catch {
    return false;
  }
};

/** Actively checks the server for a newer PWA service worker release. */
export const checkForPwaUpdate = async (): Promise<PwaUpdateCheckResult> => {
  if (!isPwaUpdateSupported()) {
    return { status: 'unsupported' };
  }

  try {
    const registration = await getRegistration();
    if (!registration) {
      return { status: 'unsupported' };
    }

    if (registration.waiting) {
      return { status: 'update-ready' };
    }

    await registration.update();

    if (registration.installing) {
      await waitForInstallingWorker(registration.installing);
    }

    if (registration.waiting) {
      return { status: 'update-ready' };
    }

    return { status: 'up-to-date' };
  } catch {
    return { status: 'offline' };
  }
};

/**
 * Activates a waiting service worker (via ACTIVATE_UPDATE message) and reloads the page
 * once the new controller takes over.
 */
export const applyPwaUpdate = async (
  reload: () => void = () => {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  },
): Promise<boolean> => {
  if (!isPwaUpdateSupported()) return false;

  try {
    const registration = await getRegistration();
    const waiting = registration?.waiting;
    if (!waiting) {
      reload();
      return true;
    }

    const timers: { fallback?: ReturnType<typeof setTimeout>; listener?: () => void } = {};
    try {
      await Promise.race([
        new Promise<void>((resolve) => {
          timers.fallback = setTimeout(() => resolve(), RELOAD_FALLBACK_MS);
        }),
        new Promise<void>((resolve) => {
          const handleControllerChange = () => {
            timers.listener = undefined;
            navigator.serviceWorker.removeEventListener?.(
              'controllerchange',
              handleControllerChange,
            );
            resolve();
          };
          timers.listener = handleControllerChange;
          navigator.serviceWorker.addEventListener?.('controllerchange', handleControllerChange);
          waiting.postMessage({ type: UPDATE_MESSAGE_TYPE });
        }),
      ]);
    } finally {
      if (timers.fallback !== undefined) clearTimeout(timers.fallback);
      if (timers.listener) {
        navigator.serviceWorker.removeEventListener?.('controllerchange', timers.listener);
      }
    }
    reload();
    return true;
  } catch {
    return false;
  }
};
