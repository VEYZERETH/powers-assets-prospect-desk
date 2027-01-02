import type { NextRequest } from "next/server";
import { json, options } from "@/lib/http";
import { getSupabaseConfig } from "@/lib/supabase";
import { gmailOAuthReady } from "@/lib/google-gmail";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }
export function GET(request: NextRequest) {
  const db = getSupabaseConfig();
  const placesLimit = Number(process.env.PA_PLACES_DAILY_LIMIT || "0");
  return json(request, {
    ok: true,
    version: "1.3.0",
    backend: true,
    cloudSync: db.ready,
    multiUser: db.ready,
    gmailOAuth: gmailOAuthReady(),
    gmailRead: gmailOAuthReady(),
    gmailSend: gmailOAuthReady(),
    placesConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY),
    placesEnabled: Boolean(process.env.GOOGLE_MAPS_API_KEY) && placesLimit > 0,
    placesDailyLimit: placesLimit,
    frontendOriginConfigured: Boolean(process.env.PA_FRONTEND_URL && process.env.PA_ALLOWED_ORIGINS),
    notes: {
      gmail: "Gmail inbox access uses gmail.readonly (restricted) and gmail.send (sensitive) scopes.",
      places: "Google Places calls are server-side and disabled unless an API key and a positive daily quota are configured.",
      data: "Mailbox content is returned on demand and is not stored as prospect data by this service.",
    },
  });
}
