import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** True if the signed-in user currently holds any of the roles (checked in Postgres). */
export async function hasAnyRole(supabase: SupabaseClient, roles: string[]): Promise<boolean> {
  const results = await Promise.all(roles.map((p_peran) => supabase.rpc("has_role", { p_peran })));
  return results.some((r) => r.data === true);
}
