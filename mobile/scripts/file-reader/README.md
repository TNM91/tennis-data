# TenAceIQ import planner

The standalone planner and the signed-in captain tool share one spreadsheet reader. Neither sends workbooks to the server.

## Team imports

**Season readiness** opens after you save through **Choose season files**. You can also reopen it from **Import roster & schedule** without selecting a file. Confirm player connections, fill in missing venues, review who still needs to reply and check lineup coverage by date. A suggested name needs your confirmation. Only players who reply **In** count toward coverage. Changing the preview size leaves your alert settings alone.

Location edits keep the original match and its replies. You can choose to notify teammates who replied. **Review recipients** opens a private reminder preview for teammates who have yet to respond. Nothing is sent when you open the checklist.

From **Season readiness**, tap **Start season kickoff**. You can move between the three steps in any order.

1. **Invite** shows uninvited contacts first. Connect existing teammates, or share a link or draft an email for one player. Mark them invited after sending.
2. **Replies** lets you pick up to three dates and check the eligible recipients for each. A teammate missing replies for two matches can receive two private reminders in Updates. Review the totals and tap **Send** to confirm. Each date uses its one season reminder. Players who reply before delivery are skipped. If the connection drops, **Retry remaining reminders** keeps the original request IDs and skips confirmed deliveries.
3. **Calendar** previews upcoming dates and flags missing locations. Share the .ics file for a snapshot without roster contacts or replies. Teammates can use **Team season → Sync calendar** for updates.

For a revised schedule, use **Choose season files** and select the updated file. Map the match status column if the file has one. Tap **Changes** to focus on new or changed rows. Check the opponent, date, local time, side and venue before approving a move. A move keeps the match’s replies. **Add as rematch** creates a separate date. Manage the active match through **Next match**.

Rows marked cancelled, postponed or bye are excluded from publishing. If two rows disagree on the status of the same match, check the source and skip the incorrect row. A missing date stays scheduled. After you finish, select a flagged date to check its replies in **Team season**. Cancelling a date there requires separate confirmation.

In Chats, open your captain-managed team’s General chat and tap Team → Import roster & schedule. You can also open the importer from Next match → Team season or Captain center. Choose season files accepts a roster and a schedule together. Use Add second file to pick them separately. Remove a file to replace it without losing the other selection. Quick add from one file is available for a single worksheet. Confirm permission, review the columns and choose the match time zone. Edit or skip flagged rows and check the destination and count before confirming. Leaving the draft discards it.

- **Roster** accepts a player name or first and last name, an optional team check and a position label. The team importer selects recognized email and phone headers for review. Choose Ignore to skip a column. Team roster shows joined teammates alongside captain-only contacts. Importing never creates an account, sends an invitation or grants a role. Remove deletes just the imported contact. Imported rows follow the importing captain’s room participation and are removed if that participation is deleted.
- **Schedule** accepts an upcoming date, time, opponent and location, with optional address, city and court. Map Home as Team and Away as Opponent. For paired home and visiting columns, choose the name your team uses in the file. Check the home and away counts and each opponent. Only exact names are preselected. If a longer label contains your full team name and there is a single clear match, tap Use this team to confirm it or choose another team from the list. The choice applies to this file and never renames the team. Home and away are review labels. Dates must follow the current match. The team schedule accepts one match per date and up to 52 upcoming season dates. Players see published dates in Team season and their calendars. Existing replies and the current match are preserved.
- **Date order** uses unambiguous dates in the selected column to suggest month or day first. Conflicting or insufficient evidence leaves unclear dates for review. Confirm the order and time zone. Use Skip past matches to set aside earlier starts in that zone before publishing. Skipped matches stay at the end of the draft for review and can be included again.
- Review up to 150 imported contacts per team. The team API limits each request to 32 KiB. Split larger files into batches. Captains can skip conflicts and retry without overwriting another captain’s changes.
- In Chats, open the team’s General conversation and choose Team → Team roster. Add a player manually, choose a contact on your phone or import a file. Review and confirm before saving. Invite individual players from the roster or open Team schedule and My availability.

- To fill missing phone numbers or emails, import the roster again and confirm each matching player. Existing values are preserved. Apply `supabase/migrations/20261224000100_captain_contact_completion.sql` before releasing the matching API and mobile updates.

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

- Supports .xlsx with visible worksheets, .xls table exports, comma or semicolon CSV, and TSV. For binary .xls, save as .xlsx or CSV first. Text files should use UTF-8 or UTF-16 with a byte order mark.
- A table export is an HTML document with an .xls extension. The reader finds roster and schedule headings, separates nested tables and uses cell text only. It ignores links, media, scripts, HTML hidden attributes and common inline hiding styles. It does not evaluate stylesheets. Unmerge vertically joined cells before importing. Review the chosen table and row count. In the standalone reader, select contact columns explicitly.
- File size up to 5 MB. Each sheet supports 1,500 nonempty rows and 80 columns. Individual fields are limited to 4,000 characters. Large, encrypted or malformed workbooks can be rejected before preview.
- The workbook reader ignores formatting, formulas, errors, hidden rows and columns, external links and hidden sheets. It reads raw numbers. Keep phone numbers with leading zeros in text cells.
- Inspect inferred values before saving. The duplicate check compares the mapped values of included rows within one draft. Name matching never grants access or merges people.
