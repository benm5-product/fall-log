# Fall log

A simple, large-button app for recording falls and near misses, so there is a
reliable record for NDIS applications and reviews, GPs and OTs.

- **Use it:** https://benm5-product.github.io/fall-log/ (open in Safari on an
  iPhone or iPad, then Share → Add to Home Screen)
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
