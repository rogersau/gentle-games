const { version } = require('./package.json');
const { getSentryRelease } = require('./scripts/release');

/**
 * Expo configuration for Gentle Games.
 *
 * Includes Sentry plugin for automatic source map upload.
 */
module.exports = {
  name: 'Gentle Games',
  slug: 'gentle-games',
  version,
  orientation: 'portrait',
  icon: './assets/pwa/icon-512x512.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#FBF8F1',
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#FBF8F1',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.gentlegames.app',
    buildNumber: '1.2.0',
  },
  android: {
    adaptiveIcon: {
      foregroundImage: './assets/pwa/icon-512x512-maskable.png',
      backgroundColor: '#FBF8F1',
    },
    edgeToEdgeEnabled: true,
    predictiveBackGestureEnabled: false,
    package: 'com.gentlegames.app',
    versionCode: 2,
  },
  web: {
    bundler: 'metro',
    output: 'single',
    name: 'Gentle Games',
    shortName: 'Gentle Games',
    themeColor: '#FBF8F1',
    backgroundColor: '#FBF8F1',
    display: 'standalone',
    favicon: './assets/pwa/icon-32x32.png',
    icons: [
      {
        src: './assets/pwa/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: './assets/pwa/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: './assets/pwa/icon-512x512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: './assets/pwa/icon-180x180.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  },
  experiments: {
    baseUrl: process.env.EXPO_BASE_URL ?? '',
  },
  plugins: [
    'expo-asset',
    'expo-audio',
    'expo-font',
    './plugins/withAndroidReleaseSigning',
    [
      '@sentry/react-native/expo',
      {
        // Sentry organization slug
        organization: process.env.SENTRY_ORG || 'your-org',
        // Sentry project slug
        project: process.env.SENTRY_PROJECT || 'gentle-games',
      },
    ],
  ],
  extra: {
    // Expose Sentry DSN to app (will be used by sentry.ts)
    sentryDsn: process.env.SENTRY_DSN,
    // Enable Sentry in development mode for testing
    sentryDebug: process.env.SENTRY_DEBUG === 'true',
    sentryRelease: getSentryRelease(version),
    // PostHog analytics
    posthogApiKey: process.env.POSTHOG_API_KEY,
    posthogHost: process.env.POSTHOG_HOST || 'https://eu.i.posthog.com',
    posthogDebug: process.env.POSTHOG_DEBUG === 'true',
  },
};
