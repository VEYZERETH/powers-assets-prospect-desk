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

## Files

- `index.html` — app layout.
- `styles.css` — responsive interface.
- `app.js` — prospect CRM and local persistence.
- `data.js` — starter pipeline data and outreach drafts.
- `manifest.webmanifest` — PWA metadata.
- `sw.js` — offline cache.
- `icon.svg` — app icon.
- `CONTACT-PACK.md` — researched contact routes and message drafts.
