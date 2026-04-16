# Google Play release (Expo + EAS)

This project is now configured for Expo EAS Android builds.

## 0) Security first (required)

If secrets were pushed before, do this immediately:

1. Rotate Firebase Web API key in Google Cloud Console.
2. Revoke/regenerate iOS and Android app keys if needed.
3. In GitHub secret scanning alerts, close alerts only after key rotation is done.
4. Keep all Firebase config files out of git history going forward.

## 1) One-time setup

1. Install EAS CLI:
   - `npm install -g eas-cli`
2. Log in:
   - `eas login`
3. Link this app to Expo project:
   - `eas init`

## 2) Firebase Web config for Expo app runtime

1. Create a local `.env` file from `.env.example`.
2. Fill all `EXPO_PUBLIC_FIREBASE_*` values using Firebase project settings.
3. Do not commit `.env`.

## 3) Firebase native files (Android + iOS)

1. In Firebase Console, add Android app package:
   - `com.johntenkhant.curse`
2. Download `google-services.json`
3. Place file at project root:
   - `./google-services.json`
4. Keep `GoogleService-Info.plist` at project root for iOS.
5. Both files are gitignored for safety.

## 4) Store native files as EAS file secrets (recommended)

Run these once:

- `eas secret:create --scope project --type file --name GOOGLE_SERVICES_JSON --value ./google-services.json`
- `eas secret:create --scope project --type file --name GOOGLE_SERVICES_INFO_PLIST --value ./GoogleService-Info.plist`

This avoids committing native Firebase files.

## 5) Build Android AAB for Play Store internal testing

- `npm run eas:build:android`

EAS will produce an `.aab` artifact suitable for Google Play.

## 6) Submit to Google Play internal track

Option A (upload from EAS automatically):
- `npm run eas:submit:android`

Option B (manual upload):
- Download the `.aab` from EAS build page and upload in Play Console.

## 7) Versioning rules for Play updates

- Keep `expo.version` semver (example: `1.0.1`)
- `android.versionCode` must increase on every Play release
- Current value is `android.versionCode = 1`

## 8) Useful checks

- `npx expo doctor`
- `eas build:configure`

