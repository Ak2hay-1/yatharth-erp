# Yatharth ERP · Android app (Flutter)

A native Android app for the Yatharth Foods ERP. Its screens are built in
Flutter for phones and talk to the live ERP (`https://erp.yatharthafoods.in`)
through a JSON API at `/api/mobile/v1`. Staff sign in with their usual ERP
email and password; the app keeps them signed in with a token stored in the
Android Keystore, and every screen follows the same role rules as the web ERP.

Screens in this version:

- **Sign in**
- **Home:** today's sales and production, expired stock, lots expiring in 7 and 30 days, low stock.
- **Sales orders:** list with search and status filter, order detail (call or WhatsApp the customer), confirm drafts, new draft order with customer and item pickers.
- **Stock:** stock on hand per item with search, type and low-stock filters; lots per item with expiry.
- **More:** account, open the web ERP, sign out.

Planned next: counter sale, invoices (share PDF), production, purchase, payments, customers and complaints with camera photos.

App id: `in.yatharthafoods.erp`.

## The app's API (in the ERP)

Routes live in `src/app/api/mobile/v1/` and helpers in `src/lib/mobile/`.

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/auth/login` | anyone | email + password → 30-day token |
| GET | `/me` | signed in | user, role, what the role can do |
| GET | `/dashboard` | all roles | today's figures, low stock, expiring lots |
| GET | `/stock?q=&type=&low=1` | ops | stock on hand per item |
| GET | `/stock/{itemId}` | ops | one item's lots |
| GET | `/items?q=` | ops | sellable items for order lines |
| GET | `/customers?q=` | ops | active customers |
| GET/POST | `/sales/orders` | ops | list (`q`, `status`, `page`) / create draft |
| GET | `/sales/orders/{id}` | ops | order detail |
| POST | `/sales/orders/{id}/confirm` | ops | confirm a draft (FEFO and credit checks) |

The token is an HS256 JWT signed with a key derived from `AUTH_SECRET`
(no extra secret, no database change). Role and active flag are re-read on
every request, so deactivating a user in Settings › Users locks the app too.
Writes reuse the web's server actions, so validation and business rules match.

To point a test build at a preview deployment:
`flutter run --dart-define=ERP_API=https://<preview-host>/api/mobile/v1`.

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

- `lib/api/` – API client and sign-in session.
- `lib/screens/` – one file per screen.
- `lib/widgets/`, `lib/util/` – shared widgets and Indian number/date formatting.
- `android-overlay/` – the app's own Android files (MainActivity.kt opens call/WhatsApp/web links; manifest, icons, themes).
- `tool/make_assets.py` – regenerates icons and logos from `../media/logo.png`.
- `store/play-icon-512.png` – Play Store listing icon.
