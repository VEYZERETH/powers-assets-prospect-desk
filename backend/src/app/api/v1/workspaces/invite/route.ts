import type { NextRequest } from "next/server";
import { requireWorkspace } from "@/lib/access";
import { errorMessage, json, options } from "@/lib/http";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { workspace_id?: string; email?: string; role?: string };
    const email = String(body.email || "").trim().toLowerCase();
    const role = String(body.role || "agent");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(request, { error: "Enter a valid email address." }, 400);
    if (!["admin", "agent", "partner", "viewer"].includes(role)) return json(request, { error: "Invalid invitation role." }, 400);
    const auth = await requireWorkspace(request, String(body.workspace_id || ""), ["owner", "admin"]);
    const { error: inviteError } = await auth.admin.from("pa_workspace_invites").upsert({
      workspace_id: auth.workspaceId, email, role, invited_by: auth.user.id, status: "pending",
      updated_at: new Date().toISOString(),
    }, { onConflict: "workspace_id,email" });
    if (inviteError) throw inviteError;

    let emailSent = false;
    let emailNote = "Invitation stored. The invitee can sign in with this email and the workspace invitation will be accepted.";
    try {
      const frontend = process.env.PA_FRONTEND_URL;
      if (frontend) {
        const { error } = await auth.admin.auth.admin.inviteUserByEmail(email, { redirectTo: frontend });
        if (!error) { emailSent = true; emailNote = "Supabase invitation email sent."; }
        else emailNote = "Invitation saved, but Supabase could not send email: " + error.message;
      }
    } catch (error) {
      emailNote = "Invitation saved, but email delivery is not configured: " + errorMessage(error);
    }
    return json(request, { ok: true, email, role, emailSent, note: emailNote });
  } catch (error) {
    return json(request, { error: errorMessage(error) }, 400);
  }
}
