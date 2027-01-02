import type { NextRequest } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getAdminClient, getUserClient } from "@/lib/supabase";

export type WorkspaceRole = "owner" | "admin" | "agent" | "partner" | "viewer";
export type AuthContext = { user: User; admin: SupabaseClient; accessToken: string };
export type WorkspaceContext = AuthContext & { workspaceId: string; role: WorkspaceRole };

export async function requireUser(request: NextRequest): Promise<AuthContext> {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("Sign in to continue.");
  const accessToken = match[1];
  const userClient = getUserClient(accessToken);
  const { data, error } = await userClient.auth.getUser(accessToken);
  if (error || !data.user) throw new Error("Your session is invalid or expired. Sign in again.");
  return { user: data.user, admin: getAdminClient(), accessToken };
}

export async function requireWorkspace(
  request: NextRequest,
  workspaceId: string,
  allowedRoles?: WorkspaceRole[],
): Promise<WorkspaceContext> {
  if (!workspaceId || !/^[0-9a-f-]{36}$/i.test(workspaceId)) throw new Error("A valid workspace_id is required.");
  const auth = await requireUser(request);
  const { data: membership, error } = await auth.admin
    .from("pa_workspace_memberships")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error || !membership) throw new Error("You do not have access to this workspace.");
  const role = membership.role as WorkspaceRole;
  if (allowedRoles && !allowedRoles.includes(role)) throw new Error("Your workspace role does not allow this action.");
  return { ...auth, workspaceId, role };
}

export function bearerToken(request: NextRequest): string | null {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1] || null;
}
