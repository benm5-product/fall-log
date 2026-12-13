# Fall log

A falls and near-miss log for an older person (my mum), so we have a reliable
record for NDIS, GPs and OTs. I'm her son and not a developer: explain changes
in plain English and tell me what to test on a phone.

`prototype/fall-log.html` is the source of truth for UX, flow, wording and look.

## How it's built
- React + Vite + TypeScript, one page, no router. Dexie (IndexedDB) for storage.
- `src/core/` plain logic with no React (dates, entry rules, date ranges, CSV,
  text export, report totals). Unit-tested.
- `src/export/pdf.ts` the NDIS PDF (pdf-lib + fontkit, bundled Atkinson TTFs),
  loaded only when Send opens. Built in the background so the share sheet opens
  straight from the tap (iPhones require that).
- `src/platform/` share sheet, file saving, copy. The Android app will swap
  these for native versions.
- `src/data/` the only code that touches storage. All entry reads/writes go
  through `entriesRepo` so Supabase sync can be added there later.
- `src/ui/` screens. `src/styles/app.css` colours and sizes.
- Hosted on GitHub Pages at https://benm5-product.github.io/fall-log/ (Vite
  `base: '/fall-log/'`). Pushing to `main` tests and publishes it.
- Offline: `scripts/sw-plugin.ts` writes `dist/sw.js` listing every built file.
- Android/iOS: Capacitor (`android/`, `ios/`, `capacitor.config.json`), built
  from `vite build --mode native` (`dist-native/`, base `./`). Android-only code
  is behind `isNative()` and dynamic imports, never loaded on the web.
  `.github/workflows/build-apk.yml` builds the signed APK and publishes a
  Release when `android/VERSION` is new.

## Rules
- Dates: when something happened is stored as wall-clock `occurredDate`
  ('YYYY-MM-DD') + `occurredTime` ('HH:mm') in `Australia/Sydney`. Never use
  `new Date('YYYY-MM-DD')`, `toISOString()` or the phone's own time zone for
  these; use `src/core/dates.ts`. `npm run test:tz` must pass.
- Data model: never rename or remove fields of `Entry` or change the Dexie
  schema in place. Add a new `db.version(n)` with an upgrade. Deletes are soft
  (`deletedAt`). Every write sets `updatedAt` and `dirty: 1`.
- Logging must never fail: keep the localStorage fallback in `entriesRepo.create`.
- No sample data, no network calls, no CDNs, no analytics. Fonts are bundled.
- Accessibility: Atkinson Hyperlegible, body ≥ 20px, every button ≥ 72px tall,
  WCAG AA contrast in light and dark, visible focus, screen-reader labels,
  no time limits (two-tap actions don't time out), respect reduced motion.
- Plain, kind wording. Australian formats (en-AU, day/month/year, am/pm).
- Keep dependencies minimal.
- Backups (`src/core/backup.ts`) are `{app:'fall-log', version:1, exportedAt,
  entries, settings}`. Keep restoring old backups working; restore only adds or
  updates (newer `updatedAt` wins), never deletes.
- Raise `android/VERSION` whenever the app changes, so Android gets the update.
  Never change the package id `au.falllog.app` or the signing key. Never commit
  `keystore/` or `*.jks`.
- The app must work fully offline; the Android app has no internet permission.
- Before pushing: `npm run typecheck && npm test && npm run test:tz && npm run test:e2e`.
