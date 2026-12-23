# TenAceIQ import planner

This local preview reads schedules and rosters from spreadsheets. It runs independently of the TenAceIQ site, the Schools pilot and native releases.

## Try it

Run these commands from the repository root with the app dependencies installed and Node 22.15 or newer.

```sh
node mobile/scripts/file-reader/build.mjs
node --test mobile/scripts/file-reader/reader.test.mjs
node mobile/scripts/file-reader/check.mjs
```

Open `output/file-reader/TenAceIQ-File-Reader.html` in a current browser. Pick a fictional sample or choose a file you have permission to use. Select the worksheet, check the headings and field suggestions, fix or skip flagged rows, and confirm the draft. Review one worksheet at a time. Save a draft before starting a new one.

## Data boundary

- A file stays in the browser. There is no account lookup, persistence, posting, notification or automatic geocoding. A map link sends the venue, address and city to the chosen map service only when opened.
- The saved JSON contains the draft type, format version, source row numbers and nonempty mapped values from included rows. Dates use YYYY-MM-DD and times use 24-hour local wall time. Names are text. No accounts or venue identifiers are inferred.
- A draft may contain personal details. Keep it private. A future write endpoint would need to authorize the destination, revalidate records, reconcile duplicates with existing records, confirm the time zone and enforce a second review before sending any notices.

## Limits

- Supports .xlsx with visible worksheets, comma or semicolon CSV, and TSV. Export legacy .xls files as .xlsx or CSV. Text files should use UTF-8 or UTF-16 with a byte order mark.
- File size up to 5 MB. Each sheet supports 1,500 nonempty rows and 80 columns. Individual fields are limited to 4,000 characters. Large, encrypted or malformed workbooks can be rejected before preview.
- The workbook reader ignores formatting, formulas, errors, hidden rows and columns, external links and hidden sheets. It reads raw numbers. Keep phone numbers with leading zeros in text cells.
- Inspect inferred values before saving. The duplicate check compares the mapped values of included rows within one draft. Name matching never grants access or merges people.
