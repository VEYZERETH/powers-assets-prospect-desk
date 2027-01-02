import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

type GmailConnection = {
  id: string; workspace_id: string; account_email: string; refresh_token_ciphertext: string;
  refresh_token_iv: string; refresh_token_tag: string; access_token_expires_at?: string | null;
};

export const GMAIL_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
];

export function gmailOAuthReady(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    process.env.GOOGLE_REDIRECT_URI &&
    process.env.GMAIL_TOKEN_ENCRYPTION_KEY,
  );
}

export async function getGmailConnection(admin: SupabaseClient, workspaceId: string): Promise<GmailConnection | null> {
  const { data, error } = await admin.from("pa_provider_connections")
    .select("id,workspace_id,account_email,refresh_token_ciphertext,refresh_token_iv,refresh_token_tag,access_token_expires_at")
    .eq("workspace_id", workspaceId).eq("provider", "gmail").eq("status", "connected")
    .order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Could not read Gmail connection status: " + error.message);
  return data as GmailConnection | null;
}

export async function getGmailAccessToken(admin: SupabaseClient, workspaceId: string): Promise<{ token: string; connection: GmailConnection }> {
  const connection = await getGmailConnection(admin, workspaceId);
  if (!connection) throw new Error("Connect a Gmail account first.");
  const refreshToken = decryptSecret({
    ciphertext: connection.refresh_token_ciphertext,
    iv: connection.refresh_token_iv,
    tag: connection.refresh_token_tag,
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  const payload = await response.json() as { access_token?: string; expires_in?: number; error?: string };
  if (!response.ok || !payload.access_token) throw new Error("Google token refresh failed. Reconnect Gmail. " + (payload.error || ""));
  await admin.from("pa_provider_connections").update({
    access_token_expires_at: new Date(Date.now() + (payload.expires_in || 3600) * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", connection.id);
  return { token: payload.access_token, connection };
}

export function extractMessageText(payload: Record<string, unknown>): string {
  const chunks: string[] = [];
  const visit = (part: Record<string, unknown>) => {
    const mime = String(part.mimeType || "");
    const body = (part.body || {}) as Record<string, unknown>;
    const data = typeof body.data === "string" ? body.data : "";
    if (data && (mime === "text/plain" || (mime === "text/html" && chunks.length === 0))) {
      const decoded = Buffer.from(data, "base64url").toString("utf8");
      chunks.push(mime === "text/html" ? decoded.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">") : decoded);
    }
    const parts = Array.isArray(part.parts) ? part.parts as Record<string, unknown>[] : [];
    parts.forEach(visit);
  };
  visit(payload);
  return chunks.join("\n\n").replace(/[ \t]+\n/g, "\n").trim().slice(0, 30000);
}

export function headerValue(payload: Record<string, unknown>, name: string): string {
  const headers = ((payload.payload || {}) as Record<string, unknown>).headers;
  if (!Array.isArray(headers)) return "";
  const found = (headers as Array<Record<string, unknown>>).find(h => String(h.name || "").toLowerCase() === name.toLowerCase());
  return String(found?.value || "");
}

export async function gmailFetch(token: string, path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", "Bearer " + token);
  return fetch("https://gmail.googleapis.com/gmail/v1/users/me/" + path, {
    ...init,
    headers,
    cache: "no-store",
  });
}

export { encryptSecret };
