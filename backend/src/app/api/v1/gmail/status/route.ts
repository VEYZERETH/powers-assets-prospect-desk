import type { NextRequest } from "next/server";
import { requireWorkspace } from "@/lib/access";
import { getGmailConnection, gmailOAuthReady } from "@/lib/google-gmail";
import { errorMessage, json, options } from "@/lib/http";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }

export async function GET(request: NextRequest) {
  try {
    const workspaceId = request.nextUrl.searchParams.get("workspace_id") || "";
    const auth = await requireWorkspace(request, workspaceId, ["owner", "admin", "agent"]);
    if (!gmailOAuthReady()) return json(request, { configured: false, connected: false, note: "Google OAuth credentials and the Gmail token encryption key are not configured on the backend." });
    const connection = await getGmailConnection(auth.admin, workspaceId);
    return json(request, { configured: true, connected: Boolean(connection), accountEmail: connection?.account_email || null });
  } catch (error) {
    return json(request, { error: errorMessage(error) }, 400);
  }
}
