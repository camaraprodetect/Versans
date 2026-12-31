VerSans — local SQLite storefront snapshot (2026-12-31)

1. Stop the local npm start (Ctrl+C).
2. Extract the ZIP into the project's root, alongside package.json. Keep its paths.
3. In PowerShell, if DATABASE_URL is set, remove it for this local terminal:
   Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
4. Run:
   node scripts/sync-local-storefront.js
5. When the script prints Done, run:
   npm start

The first import downloads 137 referenced uploaded images (roughly 300 MB)
directly from versans.com and saves them in your local SQLite database. Existing
identical images are reused. Interrupted downloads can resume from a local cache.
The import waits for all required DB images before changing catalog rows.

If the script reports missing static images in your local checkout, you can run:
   node scripts/sync-local-storefront.js --fetch-missing-static
This optional command downloads missing public product assets; it does not overwrite
existing static files or change source code. Use the latest project checkout.

The destination is data/versans.sqlite, or VERSANS_DB_PATH if configured.
An existing database is backed up beside it as:
   versans.sqlite.before-storefront-<timestamp>.sqlite
Existing local orders, users, reviews, sessions and private configuration are preserved.
The snapshot contains catalog overrides, display order, visibility, publication
and sale settings, seed migration markers, and storefront marketing display settings.
It excludes live customer/order records, private supplier links, private coupons,
admin credentials, payment data, and production secrets. Public product data only.

Production PostgreSQL was read only. The import script never connects to it.
Do not deploy or commit the snapshot/local database or backups to production.
The snapshot is one point in time, not a continuous connection to the live database.
