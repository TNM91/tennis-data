# TenAceIQ import planner

The standalone planner and the signed-in captain tool share one spreadsheet reader. Neither sends workbooks to the server.

## Team imports

In a captain-managed team, open Chats → General → Team → Roster & schedule. Choose one worksheet at a time. Confirm permission to read it, review mappings and choose the match time zone. Edit or skip flagged rows, review the destination and count, then confirm and tap Import players or Publish matches. Leaving the draft discards it.

- **Roster** accepts a player name or first and last name, an optional team check and a position label. Select email and phone columns explicitly to include them. View team roster shows joined teammates alongside captain-only contacts. Importing never creates an account, sends an invitation or grants a role. Remove deletes just the imported contact. Imported rows follow the importing captain’s room participation and are removed if that participation is deleted.
- **Schedule** accepts an upcoming date, time, opponent and location, with optional address, city and court. Map Home as Team and Away as Opponent for mixed home/away sheets. Dates must follow the current match. The team schedule accepts one match per date and up to 52 upcoming season dates. Players see published dates in Team season and their calendars. Existing replies and the current match are preserved.
- Review up to 150 imported contacts per team. The team API limits each request to 32 KiB. Split larger files into batches. Captains can skip conflicts and retry without overwriting another captain’s changes.
- Team import requires the first-party team API and `supabase/migrations/20261222000100_captain_roster.sql` for the roster. Release the migration and API before distributing a new client. Linked league schedules and the fictional Schools workspace do not have this action.

Run the following local checks after building the mobile bundle. The browser checks use fictional teams and mocked HTTP. The database suite runs in PGlite.

```sh
node mobile/scripts/file-reader/team-check.mjs
node node_modules/vitest/vitest.mjs run lib/__tests__/first-party-team-routes.test.ts lib/__tests__/native-team-match-reminder-db.test.ts
```

## Standalone preview

Run these commands from the repository root with the app dependencies installed and Node 22.15 or newer.

```sh
node mobile/scripts/file-reader/build.mjs
node --test mobile/scripts/file-reader/reader.test.mjs
node mobile/scripts/file-reader/check.mjs
```

Open `output/file-reader/TenAceIQ-File-Reader.html` in a current browser. Pick a fictional sample or choose a file you have permission to use. Select the worksheet, check the headings and field suggestions, fix or skip flagged rows, and confirm the draft. Review one worksheet at a time. Save a draft before starting a new one.

## Standalone data boundary

- A file stays in the browser. There is no account lookup, persistence, posting, notification or automatic geocoding. A map link sends the venue, address and city to the chosen map service only when opened.
- The saved JSON contains the draft type, format version, source row numbers and nonempty mapped values from included rows. Dates use YYYY-MM-DD and times use 24-hour local wall time. Names are text. No accounts or venue identifiers are inferred.
- A draft may contain personal details. Keep it private. The captain tool opens the original spreadsheet and never accepts a saved JSON draft as confirmation.

## Limits

- Supports .xlsx with visible worksheets, comma or semicolon CSV, and TSV. Export legacy .xls files as .xlsx or CSV. Text files should use UTF-8 or UTF-16 with a byte order mark.
- File size up to 5 MB. Each sheet supports 1,500 nonempty rows and 80 columns. Individual fields are limited to 4,000 characters. Large, encrypted or malformed workbooks can be rejected before preview.
- The workbook reader ignores formatting, formulas, errors, hidden rows and columns, external links and hidden sheets. It reads raw numbers. Keep phone numbers with leading zeros in text cells.
- Inspect inferred values before saving. The duplicate check compares the mapped values of included rows within one draft. Name matching never grants access or merges people.
