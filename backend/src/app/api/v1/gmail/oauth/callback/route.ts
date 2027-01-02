import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase";
import { encryptSecret } from "@/lib/crypto";
import { errorMessage } from "@/lib/http";

export const runtime = "nodejs";
function destination(result: string) {
  const target = process.env.PA_FRONTEND_URL;
  if (!target) return NextResponse.json({ error: "PA_FRONTEND_URL is not configured.", result }, { status: 500 });
  const url = new URL(target);
  url.searchParams.set("pa_gmail", result);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code") || "";
  const state = request.nextUrl.searchParams.get("state") || "";
  if (request.nextUrl.searchParams.has("error")) return destination("denied");
  if (!code || !/^[a-f0-9]{64}$/i.test(state)) return destination("invalid_callback");
  try {
    const admin = getAdminClient();
    const { data: oauthState, error: stateError } = await admin.from("pa_oauth_states")
      .select("*").eq("state", state).eq("provider", "gmail").is("used_at", null).maybeSingle();
    if (stateError || !oauthState || new Date(oauthState.expires_at).getTime() < Date.now()) return destination("expired_state");
    const { error: useError } = await admin.from("pa_oauth_states")
      .update({ used_at: new Date().toISOString() }).eq("id", oauthState.id).is("used_at", null);
    if (useError) throw useError;

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: process.env.GOOGLE_CLIENT_ID || "", client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        redirect_uri: process.env.GOOGLE_REDIRECT_URI || "", grant_type: "authorization_code",
      }), cache: "no-store",
    });
    const tokens = await tokenResponse.json() as { access_token?: string; refresh_token?: string; scope?: string; error?: string };
    if (!tokenResponse.ok || !tokens.access_token || !tokens.refresh_token) throw new Error("Google did not return a refresh token. Reconnect with consent. " + (tokens.error || ""));
    const profileResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
      headers: { Authorization: "Bearer " + tokens.access_token }, cache: "no-store",
    });
    const profile = await profileResponse.json() as { emailAddress?: string };
    if (!profileResponse.ok || !profile.emailAddress) throw new Error("Could not identify the connected Gmail account.");
    const encrypted = encryptSecret(tokens.refresh_token);
    const { error: saveError } = await admin.from("pa_provider_connections").upsert({
      workspace_id: oauthState.workspace_id, connected_by: oauthState.user_id, provider: "gmail",
      account_email: profile.emailAddress.toLowerCase(), status: "connected",
      refresh_token_ciphertext: encrypted.ciphertext, refresh_token_iv: encrypted.iv, refresh_token_tag: encrypted.tag,
      scopes: (tokens.scope || "").split(" ").filter(Boolean),
      connected_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }, { onConflict: "workspace_id,provider,account_email" });
    if (saveError) throw saveError;
    return destination("connected");
  } catch (error) {
    console.error("Gmail OAuth callback failed:", errorMessage(error));
    return destination("error");
  }
}
