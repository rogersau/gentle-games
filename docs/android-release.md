# Signed Android APK Releases & IzzyOnDroid Setup

Gentle Games builds signed Android release APKs automatically via [`.github/workflows/android-release.yml`](../.github/workflows/android-release.yml) and ships Fastlane metadata under [`fastlane/metadata/android/en-US/`](../fastlane/metadata/android/en-US/) for [IzzyOnDroid](https://apt.izzysoft.de/fdroid/).

## 1. Required GitHub Actions Secrets

Configure the following four repository secrets under **Settings → Secrets and variables → Actions** in `rogersau/gentle-games`:

| Secret name | Purpose |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Base64-encoded contents of the release `.jks` / `.keystore` file |
| `ANDROID_STORE_PASSWORD` | Keystore password (`-storepass`) |
| `ANDROID_KEY_ALIAS` | Signing key alias inside the keystore (e.g. `gentle-games-release`) |
| `ANDROID_KEY_PASSWORD` | Key password (`-keypass`, for PKCS12 usually same as store password) |

> Never commit a keystore file, passwords, or `.env` files to the repository.

### Generating a release keystore (if creating one for the first time)

```bash
keytool -genkeypair -v \
  -storetype PKCS12 \
  -keystore gentle-games-release.keystore \
  -alias gentle-games-release \
  -keyalg RSA \
  -keysize 4096 \
  -validity 10000

# Base64-encode for ANDROID_KEYSTORE_BASE64 (single line, no newlines)
base64 -w 0 gentle-games-release.keystore
```

Back up `gentle-games-release.keystore` and its passwords in a password manager — Android requires the same signing certificate for all future updates (including IzzyOnDroid updates).

## 2. Cutting a Signed Release

1. Update `version` in `package.json` (and `package-lock.json`), increment `android.versionCode` in `app.config.js`, and add `fastlane/metadata/android/en-US/changelogs/<versionCode>.txt`.
2. Commit and push to `master`.
3. Tag and push a release tag:

```bash
git tag v1.2.0
git push origin v1.2.0
```

The **Android Release APK** workflow will:
- Run `npm ci`, TypeScript typecheck, and i18n validation
- Run `npx expo prebuild --platform android` with `plugins/withAndroidReleaseSigning.js`
- Build `./gradlew :app:assembleRelease` signed with the release keystore
- Verify the signature with `apksigner verify --print-certs` (rejecting any debug certificate)
- Publish `gentle-games-v1.2.0.apk` and `gentle-games-v1.2.0.apk.sha256` to GitHub Releases

You can also trigger a manual build from **Actions → Android Release APK → Run workflow**.

## 3. IzzyOnDroid Metadata

Metadata for IzzyOnDroid lives in `fastlane/metadata/android/en-US/`:

- `title.txt` — App name
- `short_description.txt` — ≤ 80 chars summary
- `full_description.txt` — Full feature overview
- `changelogs/<versionCode>.txt` — Per-release changelog matching `app.config.js` `android.versionCode`
- `images/icon.png` — 512×512 app icon
- `images/featureGraphic.png` — 1024×500 Pebble & Paper banner
- `images/phoneScreenshots/*.png` — Real mobile screenshots of the app

Once the first signed GitHub Release (`v1.2.0`) is live, submit `com.gentlegames.app` via the IzzyOnDroid inclusion template pointing to `https://github.com/rogersau/gentle-games/releases`.
