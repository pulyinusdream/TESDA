# ITSM Supabase copy

`schema.sql` is the single SQL schema file for the ITSM and ATLAS tables. It is for a fresh database. The current Supabase project already has those tables and data, so do not run this file there again.

This copy uses a local Node server and PostgreSQL. The original Windows Startup shortcut, Google Sheet, and Apps Script deployment are separate. Keep this folder server-side. Do not publish Code.gs, credentials, database exports or the whole project folder as a static site.

## Local preview

Open PowerShell at C:\Paul\Paul\ITSM-supabase\supabase with Node 24. Dependencies are already installed on this PC. On a new machine run `npm.cmd ci` first.

- Run `npm.cmd run preview` and open http://127.0.0.1:4174/ to test the private PGlite database. Stop with Ctrl+C. Uploads to Supabase exclude all preview changes.
- Run `npm.cmd test` to import the snapshot into a disposable in-memory PostgreSQL database, verify every row, and check the API. Optional browser tests use `ITSM_BROWSER_TEST=1`, Playwright and Microsoft Edge.
- Use the normal portal sign-in. The existing account verifiers, role checks and maintenance rules in Code.gs run in Node. Sessions are separate from the old site. This version does not use Supabase Auth.
- This is a loopback-only server. For office-wide use a separate deployment with HTTPS, restricted network access and the database credentials on the server is needed. Do not distribute database credentials to workstations.

## Import once into an approved Supabase project

1. Review the data and destination. The snapshot includes personal information, history, and archived records. Use an authorized private project with no existing itsm schema. The database account needs permission to create the schema and tables. Do not expose the itsm schema through the Data API.
2. In the Supabase project open Connect and choose Session pooler on port 5432. Copy the PostgreSQL URI into `%LOCALAPPDATA%\ITSM-Supabase-Migration\connection.env` as ITSM_DATABASE_URL. Put the database password in ITSM_DATABASE_PASSWORD, leaving the URI placeholder in place. Never put credentials into config.js. The connection checks TLS certificates. For a direct connection, set ITSM_CA_FILE to the Supabase server CA path if needed.
3. Stop changes to the old database during final cutover. Refresh the export first if the old system has changed. The import is a one-time snapshot, with no ongoing sync from Google Sheets.
4. Run `npm.cmd run import`. It creates a private schema if needed, verifies all rows and commits only after successful verification. If you already ran schema.sql in the Supabase SQL Editor, the importer checks that the schema is empty and compatible before filling it. A repeat import fails without replacing data. Do not drop a running database to retry.
5. Run `npm.cmd start` and open http://127.0.0.1:4173/. Compare live counts and test an authorized save from each role before changing any production links. The original version remains available for rollback. Reconcile any changes made after cutover before switching back.

See https://supabase.com/docs/guides/database/connecting-to-postgres for connection settings.

## Refreshing the snapshot

Keep the source XLSX and snapshot outside the project in the current user's private staging directory. The extractor uses openpyxl and converts the source workbook's Manila dates to timestamp strings. Only stored values are migrated. The sheet presentation, formulas and Google automation are outside the database migration.

```powershell
$stage = Join-Path $env:LOCALAPPDATA 'ITSM-Supabase-Migration'
$env:PYTHONPATH = Join-Path $stage 'pydeps'
python extract.py "$stage\latest.xlsx" "$stage\snapshot.json"
npm.cmd test
```

The expected layout is the 23-tab ITSM export. ATLAS cloud entries are imported separately with `node fetch-atlas.mjs` and `node import-atlas.mjs` and served from `/Systems%20Main%20Folder/Systems/ATLAS.html` after an ITSM sign-in in the same browser tab. New ATLAS drafts, routes and birthday settings save to Supabase per ITSM account. Existing browser-only ATLAS settings from the old file URL cannot be read by the new localhost origin without an export. The separate NEXUS/AIMS source requires its own session and was excluded because its database export was not present in the copied project. Its standalone AIMS page is not served by the Supabase server. The ITSM asset registry uses the imported Semi-Expendable records. Use `npm.cmd run import:preview` only for a fresh local preview database.

## Storage

Records are partitioned in the private itsm schema by source type. Fields are JSONB objects keyed by original header names. ITSM form payloads retain their original JSON text for compatibility. Source row positions remain stable for the existing record lookups. The state table stores revisions and hashed session identifiers. All portal writes go through the server and its database transaction. Manual SQL changes bypass application permissions, cache invalidation and audit history and are unsupported.

A read-only SQL check in the authorized SQL editor can compare imported and current record counts.

```sql
select c.name, c.imported_rows, count(r.position) as current_rows
from itsm.collections c left join itsm.records r on r.collection=c.name
group by c.name, c.imported_rows order by c.name;
```
