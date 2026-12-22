const { withAppBuildGradle } = require('expo/config-plugins');

const SIGNING_MARKER = 'GENTLE_GAMES_KEYSTORE_PATH';

const RELEASE_SIGNING_BLOCK = `        release {
            def keystorePath = System.getenv("GENTLE_GAMES_KEYSTORE_PATH")
            if (keystorePath) {
                storeFile file(keystorePath)
                storePassword System.getenv("GENTLE_GAMES_STORE_PASSWORD")
                keyAlias System.getenv("GENTLE_GAMES_KEY_ALIAS")
                keyPassword System.getenv("GENTLE_GAMES_KEY_PASSWORD")
            }
        }`;

/**
 * Configures Android release APK signing in app/build.gradle using environment
 * variables during CI release builds without storing any secrets in the repo.
 */
function applyAndroidReleaseSigning(buildGradle) {
  if (buildGradle.includes(SIGNING_MARKER)) {
    return buildGradle;
  }

  let updated = buildGradle;

  const signingConfigsPattern = /(signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\n\s*\})/;
  if (!signingConfigsPattern.test(updated)) {
    throw new Error(
      'withAndroidReleaseSigning: unable to locate signingConfigs.debug block in android/app/build.gradle',
    );
  }
  updated = updated.replace(signingConfigsPattern, `$1\n${RELEASE_SIGNING_BLOCK}`);

  const releaseBuildTypePattern =
    /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/;
  if (!releaseBuildTypePattern.test(updated)) {
    throw new Error(
      'withAndroidReleaseSigning: unable to locate buildTypes.release signingConfig in android/app/build.gradle',
    );
  }
  updated = updated.replace(
    releaseBuildTypePattern,
    '$1signingConfig System.getenv("GENTLE_GAMES_KEYSTORE_PATH") ? signingConfigs.release : signingConfigs.debug',
  );

  return updated;
}

const withAndroidReleaseSigning = (config) =>
  withAppBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== 'groovy') {
      throw new Error(
        `withAndroidReleaseSigning: expected Groovy app/build.gradle, got ${modConfig.modResults.language}`,
      );
    }
    modConfig.modResults.contents = applyAndroidReleaseSigning(modConfig.modResults.contents);
    return modConfig;
  });

module.exports = withAndroidReleaseSigning;
module.exports.applyAndroidReleaseSigning = applyAndroidReleaseSigning;
