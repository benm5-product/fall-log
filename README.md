# Fall log

A simple, large-button app for recording falls and near misses, so there is a
reliable record for NDIS applications and reviews, GPs and OTs.

- **iPhone / iPad:** https://benm5-product.github.io/fall-log/ (open in Safari,
  then Share → Add to Home Screen). Works offline after the first visit.
- **Android:** https://github.com/benm5-product/fall-log/releases/latest/download/fall-log.apk
- How to install, in plain steps: [INSTALL.md](INSTALL.md)
- Everything is saved on the phone itself. Nothing is sent anywhere unless you
  choose to send the log.

## For developers

React + Vite + TypeScript, Dexie (IndexedDB). No server.

```
npm ci
npm run dev        # local preview
npm test           # unit tests
npm run test:tz    # unit tests under other time zones (proves no date drift)
npm run test:e2e   # Playwright, iPhone width, light + dark
npm run build
```

Pushing to `main` runs the tests and publishes to GitHub Pages
(`.github/workflows/deploy.yml`).

`prototype/fall-log.html` is the original prototype and the reference for
wording, flow and look.

## One codebase, three outputs

| Output | Built by | Where |
|---|---|---|
| iPhone/iPad Home Screen app (PWA, offline) | `deploy.yml` on every push to `main` | GitHub Pages |
| Android app (APK) | `build-apk.yml` when the app changes | GitHub Releases (`fall-log.apk`) |
| iOS app project (Capacitor) | by hand on a Mac with Xcode | `ios/` |

- `npm run build` makes the web app in `dist/` (with `sw.js`, which saves every
  file for offline use; see `scripts/sw-plugin.ts`).
- `npm run cap:sync` makes the phone-app build in `dist-native/` and copies it
  into `android/` and `ios/`.
- `npm run icons` redraws every icon and splash screen (`scripts/make-icons.mjs`).
- Android-only code (`src/platform/native-share.ts`) loads only inside the app.

## Releasing an Android update

1. Raise `android/VERSION` (`1.0.0` → `1.1.0` for features, `1.0.1` for fixes;
   each part 0–99). Android only installs a higher number.
2. Push to `main`. **Build Android app** builds a signed APK and publishes the
   Release `v1.1.0` with `fall-log.apk` attached.

Never change the package id `au.falllog.app` or the signing key: installed apps
could no longer update.

## Android signing

The release key is **not** in this repository. Keep `fall-log-release.jks`,
`keystore-base64.txt` and `keystore-passwords.txt` somewhere safe and private.

The workflow needs three repository secrets (Settings → Secrets and variables →
Actions): `FALL_LOG_KEYSTORE_BASE64` (contents of `keystore-base64.txt`),
`FALL_LOG_KEYSTORE_PASSWORD` and `FALL_LOG_KEY_ALIAS` (`falllog`). Without them
it only makes a test build. It checks the key's SHA-256 fingerprint before
signing, so a wrongly signed APK can't go out.

To build on your own computer (JDK 21 + Android SDK), create
`android/keystore.properties` (ignored by git):

```properties
storeFile=../keystore/fall-log-release.jks
storePassword=YOUR_PASSWORD
keyAlias=falllog
```

then `npm run cap:sync && cd android && ./gradlew assembleRelease`.

## iOS app

`ios/` is a Capacitor project. Building it needs a Mac with Xcode and an Apple
Developer account. Until then, the Home Screen web app is the iPhone version.
