# Prospect Desk 1.3 — backend and integrations foundation

## New backend project
- Added a Next.js 16 API service in `backend/`, designed for a separate Vercel project with Root Directory set to `backend`.
- Added environment-variable template and setup guide. No provider secrets or API keys are committed.

## Cloud accounts and team workspace
- Added Supabase schema for users' personal workspaces, memberships, invitations, prospects, integration connections, OAuth state, audit events and usage quotas.
- Added automatic personal-workspace provisioning, workspace membership roles and RLS policies.
- Added invitation/acceptance API routes.
- Added a browser cloud client for sign-in, workspace selection, first-upload confirmation, workspace-scoped local caches, two-way merge and realtime refresh.
- Retained the original local prospect storage key and offline-first behaviour.

## Gmail
- Added Google OAuth start/callback, encrypted refresh-token storage, connection status, inbox list/read and explicit one-recipient send routes.
- Added Google token revocation on disconnect.
- Gmail message reading is limited to owner/admin/agent roles. Sending is limited to owner/admin/agent and quota capped.
- Mailbox content is fetched on demand and not written into prospect records.

## Google Places
- Added a server-side Places API (New) text search endpoint with field masks and workspace daily quota.
- Added a review-before-capture interface in the PWA.
- Daily Places quota defaults to zero. No external request is made until a server key and positive quota are configured.

## QA
- Added backend structure/security smoke checks.
- Extended GitHub Actions to install dependencies, type-check and production-build the backend.

## Activation still required
- Create a Supabase project, run the migration and add its URL/anon/service-role keys to Vercel.
- Add the PWA URL/origin to Vercel CORS and Supabase auth redirect settings.
- Configure Google OAuth credentials and complete any required Google verification/security assessment for Gmail scopes.
- Configure Places API key and an intentional daily cap if using the billed API rather than a supported demo key.
