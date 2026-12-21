# Yatharth ERP · Android app (Flutter)

The full Yatharth Foods ERP on Android phones. The app opens the live ERP
(`https://erp.yatharthafoods.in`) in a Flutter screen built for phones, so every
section of the web ERP is in the app, including new ones such as patty
manufacturing and distributorship, and it picks up web ERP changes without an
app update. Staff sign in with their usual ERP email and password.

What the app adds on top of the web ERP:

- **Yatharth branding:** app icon, launch screen and offline screen in the ERP's colours.
- **Printing:** invoices, challans and labels open the phone's print dialog (Wi-Fi printers, Save as PDF).
- **Files:** reports, documents, attachments and RCA packs are saved to *Downloads › Yatharth ERP* and open the share sheet (WhatsApp, mail, Drive).
- **Uploads:** file fields offer the camera as well as files and photos.
- **Phone behaviour:** Android back button goes back inside the ERP; links to other sites, phone numbers and mail open in their own apps; an offline screen with *Try again*.

App id: `in.yatharthafoods.erp`.

## Build

Needs Flutter (stable, 3.47 or later) and Java 21.

```bash
cd mobile
bash tool/prepare_android.sh   # creates android/ and applies android-overlay/
flutter pub get
flutter run                    # on a connected phone or emulator
flutter build apk --release    # APK to install directly
flutter build appbundle --release   # AAB for the Play Store
```

Every push that touches `mobile/` also builds the APK and AAB on GitHub
(*Actions › Android app*); download them from the run's *Artifacts*.

## Play Store signing

Release builds use the debug key until an upload key is set. To sign for the
Play Store, create an upload keystore and add these repository secrets:
`ANDROID_KEYSTORE_BASE64` (the .jks file, base64), `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Locally, put the same values in
`mobile/android/key.properties` (`storeFile`, `storePassword`, `keyAlias`,
`keyPassword`). Never commit the keystore or key.properties.

## Layout

- `lib/` – Flutter app (`erp_screen.dart` is the ERP screen and bridge).
- `assets/yatharth-bridge.js` – injected into ERP pages only; handles print, file links and new-tab links.
- `android-overlay/` – the app's own Android files (MainActivity.kt, manifest, icons, themes).
- `tool/make_assets.py` – regenerates icons and logos from `../media/logo.png`.
- `store/play-icon-512.png` – Play Store listing icon.
