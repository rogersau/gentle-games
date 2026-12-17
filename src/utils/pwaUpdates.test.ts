import { Platform } from 'react-native';
import {
  applyPwaUpdate,
  checkForPwaUpdate,
  hasWaitingPwaUpdate,
  isPwaUpdateSupported,
} from './pwaUpdates';

describe('pwaUpdates', () => {
  const originalOS = Platform.OS;
  const originalNavigator = global.navigator;

  const setWebServiceWorker = (serviceWorker: Record<string, unknown> | undefined) => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    Object.defineProperty(global, 'navigator', {
      value: serviceWorker ? { serviceWorker } : {},
      configurable: true,
    });
  };

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    Object.defineProperty(global, 'navigator', { value: originalNavigator, configurable: true });
    jest.restoreAllMocks();
  });

  it('reports unsupported on native platforms', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    expect(isPwaUpdateSupported()).toBe(false);
    expect(await hasWaitingPwaUpdate()).toBe(false);
    expect(await checkForPwaUpdate()).toEqual({ status: 'unsupported' });
    expect(await applyPwaUpdate(jest.fn())).toBe(false);
  });

  it('detects an already-waiting service worker update immediately', async () => {
    const waitingWorker = { postMessage: jest.fn() };
    const registration = { waiting: waitingWorker, update: jest.fn() };
    setWebServiceWorker({
      register: jest.fn().mockResolvedValue(registration),
      getRegistration: jest.fn().mockResolvedValue(registration),
    });

    expect(isPwaUpdateSupported()).toBe(true);
    expect(await hasWaitingPwaUpdate()).toBe(true);
    expect(await checkForPwaUpdate()).toEqual({ status: 'update-ready' });
    expect(registration.update).not.toHaveBeenCalled();
  });

  it('checks the server and waits for a newly installing worker to finish', async () => {
    let stateChangeListener: (() => void) | undefined;
    const installingWorker: Record<string, unknown> = {
      state: 'installing',
      addEventListener: jest.fn((event: string, cb: () => void) => {
        if (event === 'statechange') stateChangeListener = cb;
      }),
      removeEventListener: jest.fn(),
    };
    const registration: Record<string, unknown> = {
      waiting: null,
      installing: null,
      update: jest.fn().mockImplementation(async () => {
        registration.installing = installingWorker;
        setTimeout(() => {
          installingWorker.state = 'installed';
          registration.waiting = installingWorker;
          stateChangeListener?.();
        }, 0);
      }),
    };
    setWebServiceWorker({
      register: jest.fn().mockResolvedValue(registration),
      getRegistration: jest.fn().mockResolvedValue(registration),
    });

    expect(await checkForPwaUpdate()).toEqual({ status: 'update-ready' });
    expect(registration.update).toHaveBeenCalledTimes(1);
  });

  it('reports up-to-date when no new worker is found and offline on network error', async () => {
    const registration = {
      waiting: null,
      installing: null,
      update: jest.fn().mockResolvedValue(undefined),
    };
    setWebServiceWorker({
      register: jest.fn().mockResolvedValue(registration),
      getRegistration: jest.fn().mockResolvedValue(registration),
    });
    expect(await checkForPwaUpdate()).toEqual({ status: 'up-to-date' });

    registration.update.mockRejectedValueOnce(new Error('offline'));
    expect(await checkForPwaUpdate()).toEqual({ status: 'offline' });
  });

  it('posts ACTIVATE_UPDATE to the waiting worker and reloads on controllerchange', async () => {
    let controllerChangeListener: (() => void) | undefined;
    const waitingWorker = {
      postMessage: jest.fn(() => {
        controllerChangeListener?.();
      }),
    };
    const registration = { waiting: waitingWorker };
    setWebServiceWorker({
      register: jest.fn().mockResolvedValue(registration),
      getRegistration: jest.fn().mockResolvedValue(registration),
      addEventListener: jest.fn((event: string, cb: () => void) => {
        if (event === 'controllerchange') controllerChangeListener = cb;
      }),
      removeEventListener: jest.fn(),
    });

    const reload = jest.fn();
    expect(await applyPwaUpdate(reload)).toBe(true);
    expect(waitingWorker.postMessage).toHaveBeenCalledWith({ type: 'ACTIVATE_UPDATE' });
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
