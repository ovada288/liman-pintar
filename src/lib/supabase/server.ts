import { cache } from "react";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Profile } from "@/types/database";
import { getSupabaseEnv } from "@/lib/supabase/env";
export { createAdminClient } from "./admin";

/**
 * Creates a server-side Supabase client with cookie management.
 * Supports modern Supabase publishable keys (sb_publishable_...) and legacy anon keys.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseEnv();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if you have middleware refreshing user sessions.
        }
      },
    },
  });
}

/**
 * Request-level memoized authenticated user lookup (React cache).
 * Ensures supabase.auth.getUser() executes at most once per server request cycle.
 */
export const getCachedUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
});

/**
 * Request-level memoized profile lookup (React cache).
 * Combines authenticated user verification and profile fetch once per request cycle.
 */
export const getCurrentUser = cache(async () => {
  const user = await getCachedUser();
  if (!user) return { user: null, profile: null as Profile | null };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return {
    user,
    profile: (profile as Profile | null) || null,
  };
});

export const getProfile = cache(async () => {
  const { profile } = await getCurrentUser();
  return profile;
});
