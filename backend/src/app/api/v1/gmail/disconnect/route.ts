import type { NextRequest } from "next/server";
import { requireWorkspace } from "@/lib/access";
import { errorMessage, json, options } from "@/lib/http";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { workspace_id?: string };
    const auth = await requireWorkspace(request, String(body.workspace_id || ""), ["owner", "admin"]);
    const { error } = await auth.admin.from("pa_provider_connections")
      .update({ status: "disconnected", refresh_token_ciphertext: "", refresh_token_iv: "", refresh_token_tag: "", updated_at: new Date().toISOString() })
      .eq("workspace_id", auth.workspaceId).eq("provider", "gmail");
    if (error) throw error;
    return json(request, { ok: true });
  } catch (error) {
    return json(request, { error: errorMessage(error) }, 400);
  }
}
