# Yatharth ERP · Android app (Flutter)

A native Android app for the Yatharth Foods ERP. Its screens are built in
Flutter for phones and talk to the live ERP (`https://erp.yatharthafoods.in`)
through a JSON API at `/api/mobile/v1`. Staff sign in with their usual ERP
email and password; the app keeps them signed in with a token stored in the
Android Keystore, and every screen follows the same role rules as the web ERP.

Every section of the web ERP is in the app, grouped like the web sidebar and
shown by role (Staff, Admin, Super Admin):

- **Home:** today's sales and production, expired and expiring lots, low stock; search; quick create.
- **Manufacturing:** brands, work orders (start, record batch/BMR, reverse, cancel), production batches, recipes.
- **Distribution:** brands with principals.
- **Sales:** sales orders (edit, confirm, invoice, repeat, cancel), samples and trials with feedback, counter sale, invoices (confirm, edit draft, dispatch checklist, cancel).
- **Purchase:** purchase orders, goods receipt with lot/mfg/expiry, supplier bills.
- **Inventory:** stock with lots, batches, movements, stock adjustment and waste.
- **Money:** payments in and out with allocation to invoices/bills, reports and KPIs with CSV downloads.
- **Quality:** complaints with camera photos and RCA pack, SOPs, documents with file upload, monthly focus.
- **Masters:** items (with costing and FSSAI label), parties (call/WhatsApp, outstanding), website catalog.
- **Setup:** company settings, costing markups, users.
- **Help:** the same user manual as the web.

Still on the web only: product image uploads and SOP/recipe translations.

App id: `in.yatharthafoods.erp`.

## The app's API (in the ERP)

Routes live in `src/app/api/mobile/v1/` and helpers in `src/lib/mobile/`.

| Method | Path | What |
|---|---|---|
| POST | `/auth/login` | email + password → 30-day token |
| GET | `/me`, `/dashboard`, `/meta`, `/reports`, `/help`, `/search?q=` | user, home figures, form options, KPIs, manual, search |
| GET | `/r/{resource}?q=&status=&filter=&page=` | any list (salesOrders, invoices, purchaseOrders, grns, supplierBills, workOrders, productionBatches, recipes, batches, stockMoves, payments, complaints, documents, items, parties, brands, users, openDocs) |
| GET | `/r/{resource}/{id}` | one record with its lines |
| POST | `/actions/{name}` | run a web server action: JSON `{id?, active?, fields}` or multipart with files |
| GET | `/files/{kind}/{id}` | document, complaint-attachment, rca-pack, cost-attachment, report/{kind} |
| GET/POST | `/stock`, `/items`, `/customers`, `/sales/orders…` | first-version routes, still used by Stock |

Each list names the roles that may read it (`src/lib/mobile/resources.ts`), and
every action runs the web's own server action, which checks the role itself
(`src/lib/mobile/actions.ts`, an explicit allow-list). Sign-in, sign-out and
website-sync secrets are not exposed.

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
- `lib/kit/` – shared building blocks: paged lists, record pages, forms, pickers, actions, files.
- `lib/modules/` – one file per ERP area (sales, production, purchase, inventory, money, quality, masters).
- `lib/screens/` – sign-in, home shell, dashboard, stock, menu.
- `lib/widgets/`, `lib/util/` – shared widgets and Indian number/date formatting.
- `android-overlay/` – the app's own Android files (MainActivity.kt opens call/WhatsApp/web links; manifest, icons, themes).
- `tool/make_assets.py` – regenerates icons and logos from `../media/logo.png`.
- `store/play-icon-512.png` – Play Store listing icon.
