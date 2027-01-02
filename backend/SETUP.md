# Powers Assets Prospect Desk — backend setup (v1.3)

This backend is scaffolded for a **Vercel Hobby + Supabase Free** starting configuration. It is safe to deploy before paid Google integrations are activated: health/status work without credentials; cloud data, Gmail and Places return clear disabled states until project settings are added.

## Included

- Supabase Auth sign-up/sign-in and automatic personal workspace creation.
- Workspace memberships and roles: owner, admin, agent, partner and viewer.
- Postgres Row Level Security (RLS) for workspace isolation.
- Cross-device prospect sync using workspace-scoped records and Supabase Realtime.
- Workspace invitations and invite acceptance.
- Google OAuth for Gmail, encrypted server-side refresh-token storage, inbox list/read and one-recipient sends.
- Server-side Google Places (New) Text Search with a per-workspace daily quota.
- Health, capability-status and integration-event endpoints.

The existing GitHub Pages PWA remains the user interface. It continues to run locally without signing in. Cloud functions are opt-in.

## 1. Create Supabase project

1. Create a Supabase project in the dashboard.
2. Open SQL Editor and run the full file `supabase/migrations/001_initial.sql`.
3. In Project Settings → API, copy the Project URL, anon/public key and service-role key.
4. In Authentication → URL Configuration, set the Site URL to the exact GitHub Pages app URL. Add that URL to Additional Redirect URLs.
5. In Authentication → Providers → Email, enable email/password sign-up. Keep email confirmation enabled for a real team app and configure email delivery. The default email sender has testing limits; production may require custom SMTP.
6. Configure reasonable password/session settings and consider MFA for workspace owners.

The anon/publishable key is designed to be public. The service-role key bypasses RLS and must never appear in the PWA, browser storage or public repository.

## 2. Deploy backend to Vercel

Create a Vercel project linked to this repository with **Root Directory = backend** and the Hobby plan. Leave the build command and output settings at their detected defaults.

Add these Production environment variables:

| Variable | Value |
|---|---|
| SUPABASE_URL | Supabase Project URL |
| SUPABASE_ANON_KEY | Supabase anon/publishable key |
| SUPABASE_SERVICE_ROLE_KEY | Supabase service-role secret |
| PA_FRONTEND_URL | Exact full GitHub Pages app URL, including its path |
| PA_ALLOWED_ORIGINS | Exact origin only, e.g. https://veyzereth.github.io (no path) |

Deploy and test `/api/v1/health` and `/api/v1/status` on your Vercel backend URL.

Set the backend URL, Supabase URL and Supabase anon key in the PWA's **Cloud & integrations** screen. Never put the service-role key into that screen.

For local development, copy `.env.example` to `.env.local` in backend/. Never commit .env.local.

## 3. Google Places discovery

Places calls run only on the backend. The API key is never sent to the browser.

1. In Google Cloud Console, create/select a project and enable Places API (New).
2. Create a server key. Restrict it to Places API (New), and apply server/IP restrictions where practical.
3. Set Vercel variable GOOGLE_MAPS_API_KEY.
4. Set PA_PLACES_DAILY_LIMIT to a small positive number (for example 5 or 10) only when ready to search.

Google's current Places documentation describes a no-cost Maps Demo Key with daily quotas for prototyping. Use it only for testing and within its published restrictions. This backend defaults PA_PLACES_DAILY_LIMIT=0, so discovery stays disabled until deliberately enabled. The API requests a narrow field mask and does not request photos, ratings or reviews.

## 4. Gmail inbox and send

Create a Google Cloud OAuth **Web application**. Add this exact authorised redirect URI:

`https://YOUR-BACKEND.vercel.app/api/v1/gmail/oauth/callback`

Configure the Google OAuth consent screen. Set these Vercel variables:

- GOOGLE_CLIENT_ID
- GOOGLE_CLIENT_SECRET
- GOOGLE_REDIRECT_URI (the exact callback URL above)
- GMAIL_TOKEN_ENCRYPTION_KEY (generate once with `openssl rand -base64 32`; keep it secret and stable)
- PA_GMAIL_DAILY_SEND_LIMIT (default 10)

The Gmail flow requests only:
- `gmail.readonly` to list/read messages.
- `gmail.send` to send messages.

The browser never receives the Google refresh token. The backend stores it encrypted with AES-256-GCM in a service-role-only table. Inbox messages are fetched on demand and not copied into the prospect database. Sending is an explicit one-recipient action; there is no bulk or automatic campaign sender.

**Google approval caveat:** `gmail.readonly` is a restricted Gmail scope and `gmail.send` is sensitive. Google may require OAuth verification, a privacy policy, demo video and additional review. Google states that applications storing or transmitting restricted-scope data may need a security assessment. Do not claim the app is Google-verified until approval is complete. For personal testing, add your account as a consent-screen test user, subject to Google's current limits.

Once credentials are deployed, open Cloud & integrations, choose a workspace and click **Connect Gmail**. A workspace owner/admin performs initial connection. Other members use the shared connection subject to their role.

## 5. Roles and workspace behaviour

- Owner / Admin: invite teammates, connect/disconnect shared Gmail, manage workspace settings.
- Agent: read/write prospect records, search Places and send deliberate one-to-one Gmail messages.
- Partner / Viewer: read-only prospect access.
- Each workspace has separate prospect rows. The PWA does not silently copy one workspace's local cache into another; it asks before the first upload.
- RLS is the database security boundary. The service-role key is used only server-side after verifying the caller's Supabase JWT and membership.

## 6. Test sequence

1. Open backend `/api/v1/health`: expect `ok: true`.
2. Open backend `/api/v1/status`: review configured/disabled feature flags.
3. In the PWA, enter backend URL + Supabase URL + anon key.
4. Create your account, verify email if requested, then sign in.
5. Confirm your personal workspace appears. Press **Sync now** and confirm the first-upload dialog before uploading existing local records.
6. Sign in from another browser/device and join the same workspace using an invitation. Sync there and verify the prospects appear.
7. Connect Gmail after OAuth credentials and any required Google approval are ready. Read a message, then test sending to an address you control.
8. Activate Places only after setting a key. Start with daily limit 5; check Google usage before increasing it.

## API routes

- GET /api/v1/health
- GET /api/v1/status
- GET /api/v1/workspaces
- POST /api/v1/workspaces/invite
- POST /api/v1/workspaces/accept-invites
- GET /api/v1/gmail/status?workspace_id=...
- POST /api/v1/gmail/oauth/start
- GET /api/v1/gmail/oauth/callback
- GET /api/v1/gmail/messages?workspace_id=...&q=in%3Ainbox
- GET /api/v1/gmail/messages?workspace_id=...&message_id=...
- POST /api/v1/gmail/send
- POST /api/v1/gmail/disconnect
- POST /api/v1/places/search

Authenticated API calls use `Authorization: Bearer <Supabase access_token>`. The Supabase browser key is not a substitute for a user's access token.

## Activation boundary

The implementation is in the repository, but it cannot authenticate a real account or reach a real mailbox/database until a Supabase project is created and its keys are entered. Gmail needs Google OAuth credentials and possibly verification. Places needs a server key and explicit daily quota. These are external account/credential steps, not missing code.
