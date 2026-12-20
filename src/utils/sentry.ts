import type * as SentryType from '@sentry/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const SENTRY_DSN = Constants.expoConfig?.extra?.sentryDsn as string | undefined;
const SENTRY_DEBUG = Constants.expoConfig?.extra?.sentryDebug as boolean | undefined;
const SENTRY_RELEASE = Constants.expoConfig?.extra?.sentryRelease as string | undefined;
const INSTALL_ID_KEY = '@gentle_games_install_id';

const ALLOWED_DIAGNOSTIC_KEYS = new Set([
  'action',
  'boundary',
  'category',
  'difficulty',
  'game',
  'screen',
  'setting',
  'status',
  'value',
]);

const ALLOWED_TAG_KEYS = new Set(['error_boundary', 'screen']);

const isPrimitiveDiagnosticValue = (value: unknown): value is string | number | boolean =>
  ['string', 'number', 'boolean'].includes(typeof value);

const isSentryEnabled = !__DEV__ || SENTRY_DEBUG === true;

let telemetryEnabled = false;
let sentryInitialized = false;
let sentryModule: typeof SentryType | null = null;
let consentVersion = 0;
let activeSentryVersion = 0;
let consentQueue: Promise<void> = Promise.resolve();

async function loadSentry(): Promise<typeof SentryType> {
  sentryModule ??= await import('@sentry/react-native');
  return sentryModule;
}

function sanitizeAllowedRecord(
  data: Record<string, unknown> | undefined,
  allowedKeys: ReadonlySet<string>,
): Record<string, string | number | boolean> | undefined {
  if (!data) {
    return undefined;
  }

  const sanitized: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(data)) {
    if (allowedKeys.has(key) && isPrimitiveDiagnosticValue(value)) {
      sanitized[key] = value;
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
}

function sanitizeBreadcrumb(breadcrumb: SentryType.Breadcrumb): SentryType.Breadcrumb | null {
  if (!telemetryEnabled) {
    return null;
  }

  return {
    category: breadcrumb.category,
    type: breadcrumb.type,
    level: breadcrumb.level,
    data: sanitizeAllowedRecord(
      breadcrumb.data as Record<string, unknown> | undefined,
      ALLOWED_DIAGNOSTIC_KEYS,
    ),
  };
}

function sanitizeFrameFilename(filename?: string): string | undefined {
  const path = filename?.split(/[?#]/)[0];
  // The SDK normalizes bundle names to app:/// URLs for source-map lookup.
  // Preserve that scheme while removing filesystem paths from other frames.
  return path?.startsWith('app:///') ? path : path?.split(/[\\/]/).pop();
}

function sanitizeEvent(event: SentryType.ErrorEvent): SentryType.ErrorEvent | null {
  if (!telemetryEnabled) {
    return null;
  }

  return {
    ...event,
    message: undefined,
    user: undefined,
    request: undefined,
    logentry: undefined,
    transaction: undefined,
    threads: undefined,
    tags: sanitizeAllowedRecord(
      event.tags as Record<string, unknown> | undefined,
      ALLOWED_TAG_KEYS,
    ),
    contexts: undefined,
    extra: undefined,
    breadcrumbs: event.breadcrumbs
      ?.map((breadcrumb) => sanitizeBreadcrumb(breadcrumb))
      .filter((breadcrumb): breadcrumb is SentryType.Breadcrumb => breadcrumb !== null),
    exception: event.exception?.values
      ? {
          ...event.exception,
          values: event.exception.values.map((value) => ({
            type: value.type,
            mechanism: value.mechanism
              ? { type: value.mechanism.type, handled: value.mechanism.handled }
              : undefined,
            value: undefined,
            // Keep source locations for debugging, but discard runtime variables
            // and source snippets, which can contain user content.
            stacktrace: value.stacktrace
              ? {
                  frames: value.stacktrace.frames?.map((frame) => ({
                    filename: sanitizeFrameFilename(frame.filename),
                    function: frame.function,
                    lineno: frame.lineno,
                    colno: frame.colno,
                    in_app: frame.in_app,
                  })),
                }
              : undefined,
          })),
        }
      : event.exception,
  };
}

export function reconcileSentryConsent(enabled: boolean): Promise<void> {
  telemetryEnabled = enabled && isSentryEnabled;
  const version = ++consentVersion;
  const shouldClose = !telemetryEnabled && sentryInitialized;
  if (shouldClose) {
    sentryInitialized = false;
    activeSentryVersion = 0;
    // Stop SDK captures as soon as consent changes, before awaiting close().
    if (sentryModule) {
      const client = sentryModule.getClient();
      if (client) client.getOptions().enabled = false;
      sentryModule.setUser(null);
    }
  }

  consentQueue = consentQueue
    .catch(() => undefined)
    .then(async () => {
      if (shouldClose && sentryModule) {
        const Sentry = sentryModule;
        try {
          await Sentry.close();
        } finally {
          Sentry.getCurrentScope().clear();
          Sentry.getIsolationScope().clear();
          Sentry.getCurrentScope().setClient(undefined);
        }
      }
      // Remove the identity saved by earlier versions. Crash reports no longer
      // need a persistent user, and analytics uses its own in-memory identity.
      await AsyncStorage.removeItem(INSTALL_ID_KEY).catch(() => undefined);
      if (version !== consentVersion || !telemetryEnabled || sentryInitialized) return;

      if (!SENTRY_DSN) {
        console.warn('[Sentry] DSN not configured. Error monitoring disabled.');
        return;
      }

      const Sentry = await loadSentry();
      if (version !== consentVersion || !telemetryEnabled || sentryInitialized) return;

      Sentry.init({
        dsn: SENTRY_DSN,
        sampleRate: 1.0,
        environment: __DEV__ ? 'development' : 'production',
        release: SENTRY_RELEASE,
        debug: SENTRY_DEBUG === true,
        sendDefaultPii: false,
        enableAutoSessionTracking: false,
        initialScope: { user: undefined },
        beforeSend: (event) =>
          version === activeSentryVersion && telemetryEnabled ? sanitizeEvent(event) : null,
        beforeBreadcrumb: (breadcrumb) =>
          version === activeSentryVersion && telemetryEnabled
            ? sanitizeBreadcrumb(breadcrumb)
            : null,
      });
      activeSentryVersion = version;
      Sentry.setUser(null);
      sentryInitialized = true;
    });
  return consentQueue;
}

export function isSentryInitialized(): boolean {
  return telemetryEnabled && sentryInitialized && !!SENTRY_DSN;
}

export function captureScreenError(
  error: Error,
  context: { screen: string; boundary?: string },
): void {
  if (!isSentryInitialized() || !sentryModule) {
    return;
  }

  const tags: Record<string, string> = {
    screen: context.screen,
  };

  if (context.boundary) {
    tags.error_boundary = context.boundary;
  }

  sentryModule.captureException(error, {
    tags,
  });

  sentryModule.addBreadcrumb({
    category: 'error',
    level: 'error',
    data: sanitizeAllowedRecord(
      {
        screen: context.screen,
        boundary: context.boundary,
      },
      ALLOWED_DIAGNOSTIC_KEYS,
    ),
  });
}
