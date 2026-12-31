# Prospect Desk 1.1 — changes

- Added pipeline multi-select with select-visible and clear controls.
- Added safe bulk actions: record automatic acknowledgement, human response, delivery failure, set follow-up date, and append internal note.
- Each bulk update writes an individual activity into each prospect's history.
- Automatic acknowledgements are classified separately and never imply a human response or a confirmed property requirement.
- Added explicit response classification on prospect cards and detail view.
- Added Email Watch page with selected sender addresses, optional separate reply-from addresses, Gmail OR filter query, copy and Gmail search actions.
- Added Android Gmail label notification instructions.
- Added optional reply sender address field in contact editor.
- Retained the existing localStorage key and backup structure to preserve current device records when updating the same GitHub Pages origin.
- Bumped service-worker cache version to `v1.1` so updated assets can replace the old app shell.

## Before replacing the GitHub files

1. Open the currently installed Prospect Desk on the same phone/browser where the records are stored.
2. Tap the download/export button and save a JSON backup.
3. Replace the repository files with the files from this release.
4. Reopen/refresh the GitHub Pages app while online; allow the updated service worker to install. If the old view remains, close and reopen the PWA or refresh the page once more.
5. Confirm that your existing company records are still present before continuing.
