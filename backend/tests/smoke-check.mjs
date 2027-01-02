import fs from "node:fs";
import assert from "node:assert/strict";

const files = [
  "package.json", "src/app/page.tsx", "src/app/layout.tsx",
  "src/app/api/v1/health/route.ts", "src/app/api/v1/status/route.ts",
  "src/app/api/v1/workspaces/route.ts", "src/app/api/v1/workspaces/invite/route.ts",
  "src/app/api/v1/gmail/oauth/start/route.ts", "src/app/api/v1/gmail/oauth/callback/route.ts",
  "src/app/api/v1/gmail/messages/route.ts", "src/app/api/v1/gmail/send/route.ts",
  "src/app/api/v1/places/search/route.ts", "src/lib/access.ts", "src/lib/crypto.ts",
  "src/lib/google-gmail.ts", "supabase/migrations/001_initial.sql", ".env.example"
];
for (const file of files) assert.ok(fs.existsSync(file), "Missing backend file: " + file);

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
assert.equal(pkg.scripts.build, "next build");
const migration = fs.readFileSync("supabase/migrations/001_initial.sql", "utf8");
assert.match(migration, /enable row level security/ig);
assert.match(migration, /pa_is_workspace_member/);
assert.match(migration, /pa_consume_daily_quota/);
const access = fs.readFileSync("src/lib/access.ts", "utf8");
assert.match(access, /auth\.getUser/);
assert.match(access, /pa_workspace_memberships/);
const gmail = fs.readFileSync("src/app/api/v1/gmail/send/route.ts", "utf8");
assert.match(gmail, /requireWorkspace[\s\S]*owner[\s\S]*agent/);
assert.match(gmail, /recipient_domain/);
const oauth = fs.readFileSync("src/app/api/v1/gmail/oauth/callback/route.ts", "utf8");
assert.match(oauth, /encryptSecret/);
const places = fs.readFileSync("src/app/api/v1/places/search/route.ts", "utf8");
assert.match(places, /X-Goog-Api-Key/);
assert.match(places, /PA_PLACES_DAILY_LIMIT/);
const env = fs.readFileSync(".env.example", "utf8");
assert.ok(!/sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}/.test(env), "Example env file must not contain real credentials");
console.log("Backend structure and security smoke checks passed.");
