import type { SupabaseClient } from "@supabase/supabase-js";

export async function consumeDailyQuota(
  admin: SupabaseClient,
  workspaceId: string,
  action: string,
  limit: number,
): Promise<boolean> {
  if (!Number.isInteger(limit) || limit < 1) return false;
  const { data, error } = await admin.rpc("pa_consume_daily_quota", {
    p_workspace_id: workspaceId,
    p_action: action,
    p_daily_limit: limit,
  });
  if (error) throw new Error("Usage limit could not be checked: " + error.message);
  return data === true;
}
