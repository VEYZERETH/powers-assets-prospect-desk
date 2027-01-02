import type { NextRequest } from "next/server";
import { requireWorkspace } from "@/lib/access";
import { errorMessage, json, options } from "@/lib/http";
import { getGmailConnection } from "@/lib/google-gmail";
import { decryptSecret } from "@/lib/crypto";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { workspace_id?: string };
    const auth = await requireWorkspace(request, String(body.workspace_id || ""), ["owner", "admin"]);
    const connection = await getGmailConnection(auth.admin, auth.workspaceId);
    if (connection) {
      const refreshToken = decryptSecret({
        ciphertext: connection.refresh_token_ciphertext,
        iv: connection.refresh_token_iv,
        tag: connection.refresh_token_tag,
      });
      await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: refreshToken }),
        cache: "no-store",
      }).catch(() => null);
    }
    const { error } = await auth.admin.from("pa_provider_connections")
      .update({ status: "disconnected", refresh_token_ciphertext: "", refresh_token_iv: "", refresh_token_tag: "", updated_at: new Date().toISOString() })
      .eq("workspace_id", auth.workspaceId).eq("provider", "gmail");
    if (error) throw error;
    return json(request, { ok: true });
  } catch (error) {
    return json(request, { error: errorMessage(error) }, 400);
  }
}
