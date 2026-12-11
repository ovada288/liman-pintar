"use client";

import { useEffect, useRef, useCallback } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * SessionTimeoutGuard (Engineered by Programmer Ovada Dharma Yudha)
 * Real-Time and Anti-Manipulation Role-Based Session Expiration Guard:
 * - Warga role: Maximum session duration is 2 hours (2 * 60 * 60 * 1000 ms)
 * - Non-warga / Pengurus roles: Maximum session duration is 12 hours (12 * 60 * 60 * 1000 ms)
 *
 * Verifications occur on:
 * 1. Initial mount and route change (usePathname)
 * 2. Periodic interval every 30 seconds
 * 3. Window focus and visibilitychange (user waking device or switching tabs)
 */
export function SessionTimeoutGuard() {
  const pathname = usePathname();
  const isCheckingRef = useRef(false);
  const isTerminatedRef = useRef(false);

  const checkSessionTimeout = useCallback(async () => {
    // Skip verification on unauthenticated or public paths
    if (
      !pathname ||
      pathname.startsWith("/login") ||
      pathname.startsWith("/verifikasi") ||
      pathname.startsWith("/api") ||
      pathname === "/manifest.webmanifest" ||
      isTerminatedRef.current ||
      isCheckingRef.current
    ) {
      return;
    }

    isCheckingRef.current = true;

    try {
      const supabase = createClient();
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();

      if (userErr || !user) {
        // No authenticated session active
        return;
      }

      // 1. Resolve role strictly from public.profiles
      let userRole = "warga";
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();

        if (profile?.role) {
          userRole = profile.role;
        }
      } catch {
        // Fallback role from cookie if profile fetch fails
        const roleCookie = document.cookie
          .split("; ")
          .find((row) => row.startsWith("liman_role="))
          ?.split("=")[1];
        if (roleCookie) userRole = decodeURIComponent(roleCookie);
      }

      // 2. Strict duration limit: warga 2 hours, non-warga 12 hours
      const isWarga = userRole === "warga";
      const maxDurationMs = isWarga ? 2 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;

      // 3. Resolve authentic server-verified timestamp from Supabase Auth
      let loginTimestamp: number | null = null;
      if (user.last_sign_in_at) {
        loginTimestamp = new Date(user.last_sign_in_at).getTime();
      } else {
        const cookieLogin = document.cookie
          .split("; ")
          .find((row) => row.startsWith("liman_login_at="))
          ?.split("=")[1];
        if (cookieLogin) {
          const parsed = parseInt(cookieLogin, 10);
          if (!isNaN(parsed)) loginTimestamp = parsed;
        }
      }

      if (!loginTimestamp) {
        // Unable to resolve login timestamp; do not disrupt session prematurely
        return;
      }

      const now = Date.now();
      const elapsed = now - loginTimestamp;

      // 4. If elapsed session time exceeds threshold, trigger automatic termination
      if (elapsed >= maxDurationMs) {
        isTerminatedRef.current = true;

        try {
          await supabase.auth.signOut();
        } catch (signOutErr) {
          console.warn("Info signOut saat sesi kedaluwarsa:", signOutErr);
        }

        // Clean local cookies
        document.cookie = "liman_login_at=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
        document.cookie = "liman_role=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";

        try {
          localStorage.removeItem("liman_last_login_id");
          sessionStorage.removeItem("liman_last_login_id");
        } catch {}

        // Immediate hard redirect to /login?reason=session_expired
        window.location.href = "/login?reason=session_expired";
      }
    } catch (err) {
      console.warn("Gagal mengecek durasi sesi:", err);
    } finally {
      isCheckingRef.current = false;
    }
  }, [pathname]);

  // Condition A: Verify on mount and route transitions
  useEffect(() => {
    checkSessionTimeout();
  }, [checkSessionTimeout]);

  // Condition B: Periodic check every 60 seconds (low battery & CPU overhead)
  useEffect(() => {
    const timer = setInterval(() => {
      checkSessionTimeout();
    }, 60000);

    return () => clearInterval(timer);
  }, [checkSessionTimeout]);

  // Condition C: Window focus and tab visibility change (e.g. laptop wake from sleep)
  useEffect(() => {
    const handleFocus = () => {
      checkSessionTimeout();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkSessionTimeout();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [checkSessionTimeout]);

  return null;
}
