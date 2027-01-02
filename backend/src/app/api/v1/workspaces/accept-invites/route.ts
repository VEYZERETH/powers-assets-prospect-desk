import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/access";
import { errorMessage, json, options } from "@/lib/http";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }

export async function POST(request: NextRequest) {
  try {
    const { user, admin } = await requireUser(request);
    if (!user.email) return json(request, { error: "The signed-in account has no email address." }, 400);
    const email = user.email.toLowerCase();
    const { data: invites, error } = await admin.from("pa_workspace_invites")
      .select("id,workspace_id,role").eq("email", email).eq("status", "pending");
    if (error) throw error;
    let accepted = 0;
    for (const invite of invites || []) {
      const { error: memberError } = await admin.from("pa_workspace_memberships").upsert({
        workspace_id: invite.workspace_id, user_id: user.id, role: invite.role,
      }, { onConflict: "workspace_id,user_id" });
      if (memberError) throw memberError;
      const { error: updateError } = await admin.from("pa_workspace_invites")
        .update({ status: "accepted", accepted_at: new Date().toISOString() }).eq("id", invite.id);
      if (updateError) throw updateError;
      accepted++;
    }
    return json(request, { ok: true, accepted });
  } catch (error) {
    return json(request, { error: errorMessage(error) }, 400);
  }
}
