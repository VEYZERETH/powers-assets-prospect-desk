import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/access";
import { errorMessage, json, options } from "@/lib/http";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }

export async function GET(request: NextRequest) {
  try {
    const { user, admin } = await requireUser(request);
    const { data: memberships, error } = await admin.from("pa_workspace_memberships")
      .select("workspace_id,role").eq("user_id", user.id);
    if (error) throw error;
    const ids = (memberships || []).map(row => row.workspace_id);
    const { data: workspaces, error: workspaceError } = ids.length
      ? await admin.from("pa_workspaces").select("id,name,created_at").in("id", ids)
      : { data: [], error: null };
    if (workspaceError) throw workspaceError;
    const rows = (memberships || []).map(member => ({
      id: member.workspace_id, role: member.role,
      name: workspaces?.find(w => w.id === member.workspace_id)?.name || "Workspace",
    }));
    return json(request, { user: { id: user.id, email: user.email }, workspaces: rows });
  } catch (error) {
    return json(request, { error: errorMessage(error) }, 401);
  }
}
