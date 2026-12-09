import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Creates a browser-side Supabase client.
 * Supports modern Supabase publishable keys (sb_publishable_...) and legacy anon keys.
 */
export function createClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createBrowserClient(url, anonKey);
}
