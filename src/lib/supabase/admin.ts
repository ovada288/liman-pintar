import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getServiceRoleKey, getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Klien administratif (SUPABASE_SERVICE_ROLE_KEY) — melewati RLS. HANYA untuk server.
 * Gagal dengan error bila kunci belum diset; tidak pernah turun ke anon key.
 * Pemanggil WAJIB memeriksa otorisasi sendiri sebelum memakainya.
 */
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  return createClient<any>(url, getServiceRoleKey(), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
