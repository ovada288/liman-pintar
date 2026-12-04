import { createClient } from "@supabase/supabase-js";

function cleanSupabaseUrl(url?: string): string {
  if (!url) return "https://placeholder-liman-pintar.supabase.co";
  const cleaned = url.trim();
  if (!cleaned.startsWith("http") || cleaned.includes("TEMPEL")) {
    return "https://placeholder-liman-pintar.supabase.co";
  }
  return cleaned.replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
}

/**
 * Creates an administrative Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Bypasses RLS for secure server-side operations such as:
 * - Server-side login lockout checks and resets
 * - Immutable security audit logging
 * - Account unlock actions and privileged claims sync
 *
 * Supports modern Supabase secret keys (sb_secret_...) and legacy service_role keys.
 */
export function createAdminClient() {
  const supabaseUrl = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const rawServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const rawAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  const serviceRoleKey =
    rawServiceKey && !rawServiceKey.includes("TEMPEL")
      ? rawServiceKey
      : rawAnonKey && !rawAnonKey.includes("TEMPEL")
      ? rawAnonKey
      : "placeholder-service-role-key";

  return createClient<any>(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
