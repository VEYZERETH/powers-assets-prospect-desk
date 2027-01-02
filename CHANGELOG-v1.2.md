# Prospect Desk 1.2 — changes

## Data safety and opt-out controls
- Added a per-prospect **Do not contact** flag.
- When enabled, the detail view suppresses email, phone, LinkedIn and message-copy actions.
- Opted-out contacts are removed from the Gmail sender watch list and cannot be re-added while the flag is active.
- The opt-out flag is included in CSV exports and imports.

## Pipeline and data portability
- Added response-classification filters for automatic acknowledgements, human responses, delivery failures, unclassified replies and prospects without a recorded response.
- Added CSV import with quoted-field parsing, header recognition, an eight-row preview and conservative duplicate skipping.
- Added Merge / Replace choices to JSON backup restore. Merge keeps current records unchanged; Replace downloads a safety backup first.
- Kept the existing `powersAssetsProspectDesk.v1` localStorage key and version-1 backup envelope.

## Maintenance
- Bumped the service-worker app-shell cache to v1.2.
- Added GitHub Actions syntax and smoke checks.
- Updated the README with current capabilities and intentionally unimplemented integrations.

## Important limits
- Gmail watch still generates Gmail filters; it does not read or synchronise the inbox.
- The application still stores records in the current browser profile only. Cloud sync, accounts, roles and server-side integrations remain separate backend work.
