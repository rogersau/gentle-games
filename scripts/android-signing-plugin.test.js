const { applyAndroidReleaseSigning } = require('../plugins/withAndroidReleaseSigning');

const SAMPLE_EXPO_BUILD_GRADLE = `
android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`;

describe('withAndroidReleaseSigning config plugin', () => {
  it('injects environment-driven release signingConfig into Expo app/build.gradle', () => {
    const result = applyAndroidReleaseSigning(SAMPLE_EXPO_BUILD_GRADLE);

    expect(result).toContain('System.getenv("GENTLE_GAMES_KEYSTORE_PATH")');
    expect(result).toContain('System.getenv("GENTLE_GAMES_STORE_PASSWORD")');
    expect(result).toContain('System.getenv("GENTLE_GAMES_KEY_ALIAS")');
    expect(result).toContain('System.getenv("GENTLE_GAMES_KEY_PASSWORD")');
    expect(result).toContain(
      'signingConfig System.getenv("GENTLE_GAMES_KEYSTORE_PATH") ? signingConfigs.release : signingConfigs.debug',
    );
    // Debug buildType remains on debug signing
    expect(result).toMatch(/debug\s*\{\s*signingConfig signingConfigs\.debug/);
  });

  it('is idempotent when applied multiple times', () => {
    const once = applyAndroidReleaseSigning(SAMPLE_EXPO_BUILD_GRADLE);
    const twice = applyAndroidReleaseSigning(once);
    expect(twice).toBe(once);
  });
});
