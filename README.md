# Powers Assets Prospect Desk

A phone-first, offline-capable prospecting CRM/PWA for the Powers Assets business-development workflow.

## What is included

- Prospect pipeline for Nigeria, Dubai/UAE and other markets.
- Starter records for the companies researched in this conversation.
- Contact records with public email, phone, personal LinkedIn and company LinkedIn routes where verified.
- Personalised outreach drafts saved against each contact.
- One-tap email draft launch (`mailto:`) with subject and message body prefilled where a public email is available.
- One-tap LinkedIn, company website and contact-page links.
- Prospect statuses, priorities, follow-up dates and activity history.
- Search and filters by company, country, status and priority.
- Multi-select prospects and safely log the same activity or follow-up to each selected record while keeping individual histories.
- Classify automatic acknowledgements, human responses and delivery failures separately.
- Select exact reply-sender addresses and generate a Gmail filter query for a dedicated `PA Prospect Replies` label.
- JSON backup export/import and CSV export.
- PWA manifest and service worker for install/offline use.

## Publish on GitHub Pages

1. Create a new public or private GitHub repository, for example `powers-assets-prospect-desk`.
2. Upload **all files and folders inside this ZIP** to the repository root. Do not upload only the ZIP file.
3. In GitHub, open **Settings → Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**.
5. Choose branch `main` and folder `/ (root)`, then save.
6. Wait for GitHub Pages to publish the site. Open the Pages URL in Chrome on your phone.
7. In Chrome, use **Add to Home screen** / **Install app** when offered.

No build command, npm install, API key or paid hosting is required for this version.

## Gmail reply notifications — free, selective setup

This release does **not** sign in to Gmail, read message contents, or store mailbox credentials. Instead, the Email Watch screen lets you select exact sender addresses and generates a Gmail search/filter query. Gmail remains responsible for email access and phone push notifications.

1. In the app, open **Email** / **Targeted email alerts**.
2. Tick only the contact addresses you want to watch. If replies arrive from a different sender address (for example, an autoresponder or another staff member), enter that address in **Reply sender address to watch**.
3. Copy the generated Gmail query and open Gmail in a desktop browser (or Chrome with Desktop site enabled).
4. Search using that query, then choose **Create filter**. Apply the label `PA Prospect Replies`. For the most selective alerts, also choose **Skip the Inbox (Archive it)** so these messages are separated from regular Primary-inbox notifications. Do not apply the filter to old conversations unless you intend to.
5. In Gmail for Android, open **Settings → your account → Manage labels → PA Prospect Replies**. Sync messages, then enable **Label notifications**. Disable notifications on Inbox/Primary labels if you want notifications only for the dedicated prospect-replies label; keep Android's Gmail app notifications enabled.

Google's help pages: [Create Gmail filters](https://support.google.com/mail/answer/6579) · [Set label notifications on Android](https://support.google.com/mail/answer/1075549) · [Gmail search operators](https://support.google.com/mail/answer/7190).

This is a no-subscription workflow. It uses Gmail's own filtered notifications, not a live inbox panel inside the PWA. A later direct Gmail API integration would require Google OAuth consent and a secure backend. Gmail's server push mechanism requires Cloud Pub/Sub and a backend endpoint, so it is deliberately not represented as an already-working feature in this local-first release.

## Data and privacy — important

This first release is **local-only**. Prospect records are saved in the browser storage on the device where you use the app. They do not automatically sync with another phone, computer or browser profile. Clearing browser/site data can remove the records. Use **Export backup** regularly and keep the JSON backup in another safe location. Importing a backup replaces the current workspace on that device; export first before importing.

For multi-device access, shared team accounts, cloud sync, role permissions and automatic reminders, the next version should add a real backend (for example Supabase or a secure database/API). Do not put passwords, private identity documents, confidential client documents or sensitive deal information in this local-first prototype.

## Contact and outreach rules

- Blank email/profile fields mean the route was not verified in the research completed for the starter records. Do not guess missing addresses.
- A public general inbox is not necessarily the named executive's inbox. Ask the company to route the enquiry to the relevant expansion, facilities, corporate real estate or property team.
- LinkedIn profile links do not bypass LinkedIn messaging restrictions. Use normal connection requests and wait for acceptance where direct messaging is unavailable.
- The app prepares drafts but does not send messages automatically, scrape profiles or automate LinkedIn activity.
- A company expansion announcement is not proof of a property sourcing mandate. Confirm the actual requirement and secure your commercial role in writing before sourcing property or introducing counterparties.

## Updating the starter records

You can add, edit, search, filter and update prospects inside the app. Export a JSON backup before major edits. The `data.js` file contains the initial seed records used only on first launch in a browser with no existing saved workspace.

## Release 1.1 features

- Pipeline selection checkboxes, select-visible control, bulk activity logging, bulk follow-up scheduling and internal-note updates.
- Separate response classifications for automatic acknowledgement, human response and delivery failure. Automatic acknowledgements do not mark a property requirement as confirmed.
- Email Watch page with editable reply-sender addresses, a multi-sender Gmail filter query, copy/open Gmail actions and Android label-notification instructions.
- Existing localStorage key and backup format retained for forward compatibility with the previous release. Export a JSON backup before updating GitHub Pages anyway.

## Files

- `index.html` — app layout.
- `styles.css` — responsive interface.
- `app.js` — prospect CRM and local persistence.
- `data.js` — starter pipeline data and outreach drafts.
- `manifest.webmanifest` — PWA metadata.
- `sw.js` — offline cache.
- `icon.svg` — app icon.
- `CONTACT-PACK.md` — researched contact routes and message drafts.


## Release 1.2 — data safety and import workflow

- **CSV import with preview:** accepts this app's CSV export format and common company/contact columns. Rows without a company name are ignored. Exact IDs or matching company + country + city records are skipped; rows are previewed before saving.
- **Safer JSON restore:** choose Merge or Replace. Merge never overwrites an existing prospect. Replace downloads a separate safety backup before changing the workspace.
- **Do not contact:** mark a company as opted out. The app disables outbound email, phone, LinkedIn and message-copy actions for that prospect, removes its contacts from the Email Watch sender list, and exports the flag in CSV.
- **Response filter:** separate automatic acknowledgements, human replies, bounced messages, unclassified replies and prospects with no response classification.
- **Automated repository checks:** GitHub Actions validates JavaScript syntax and runs a lightweight app/asset/data smoke check.

### Still intentionally not connected

This remains a local-first static PWA. It does not automatically sync records between devices or users, read Gmail messages, send emails or messages, scrape Google Maps, or fetch business records automatically. Gmail alerts use sender filters and labels configured in Gmail. Cloud sync, direct Gmail API access, paid Google Places data and team permissions require a secure backend, OAuth/consent, data controls and (for some providers) billing. No API keys or passwords belong in this public repository.


## Release 1.3 — backend and integrations foundation

The repository now includes a deployable backend in `backend/` plus a Cloud & Integrations screen in the PWA.

- **Cloud sync and multi-user:** Supabase Auth, personal workspaces, invitations, role-based memberships, Postgres RLS, workspace-specific sync caches and Realtime updates.
- **Gmail:** Google OAuth connection, encrypted server-side refresh tokens, inbox listing/message reading and explicit single-recipient sending.
- **Google Places:** server-side Places API (New) search with daily quota control and manual capture into the prospect list.
- **Safe defaults:** Gmail and Places remain disabled until credentials are configured. The PWA continues to work locally. The first upload to any workspace requires confirmation; separate workspace caches prevent accidental cross-team data copying.
- **Backend setup:** follow [backend/SETUP.md](backend/SETUP.md). Run [backend/supabase/migrations/001_initial.sql](backend/supabase/migrations/001_initial.sql) in Supabase SQL Editor before enabling cloud features.

The repository does not contain service-role keys, OAuth secrets, Google API keys or encryption keys. Production account provisioning and Google approval/billing remain external activation steps. The Gmail sending interface is manual and one-recipient-per-action; it is not an automated bulk mailer.
