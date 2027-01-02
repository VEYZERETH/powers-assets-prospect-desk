# Powers Assets Prospect Desk Backend

Next.js 16 API backend for the static PWA in the repository root. Deploy this directory as a separate Vercel project with Root Directory set to `backend`.

Start locally:

```bash
cp .env.example .env.local
npm install
npm run dev
```

Public readiness endpoints:
- `GET /api/v1/health`
- `GET /api/v1/status`

Apply the Supabase schema in `supabase/migrations/001_initial.sql` before using auth, workspaces or cloud sync. Full provider setup and activation instructions are in [SETUP.md](./SETUP.md).

No credentials are committed. Missing credentials leave Gmail and Places disabled. Never add the Supabase service-role key, Google client secret, Places API key or Gmail token encryption key to the browser app.
