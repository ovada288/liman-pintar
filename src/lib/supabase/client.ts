import { createBrowserClient } from "@supabase/ssr";

function cleanSupabaseUrl(url?: string): string {
  if (!url) return "https://placeholder-liman-pintar.supabase.co";
  const cleaned = url.trim();
  if (!cleaned.startsWith("http") || cleaned.includes("TEMPEL")) {
    return "https://placeholder-liman-pintar.supabase.co";
  }
  return cleaned.replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
}

/**
 * Creates a browser-side Supabase client.
 * Supports modern Supabase publishable keys (sb_publishable_...) and legacy anon keys.
 */
export function createClient() {
  const supabaseUrl = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const rawKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  const supabaseKey =
    rawKey && !rawKey.includes("TEMPEL")
      ? rawKey
      : "placeholder-anon-key-liman-pintar";

  return createBrowserClient(supabaseUrl, supabaseKey);
}
