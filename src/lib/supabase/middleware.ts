import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { UserRole } from "@/types/database";

function cleanSupabaseUrl(url?: string): string {
  if (!url) return "https://placeholder-liman-pintar.supabase.co";
  const cleaned = url.trim();
  if (!cleaned.startsWith("http") || cleaned.includes("TEMPEL")) {
    return "https://placeholder-liman-pintar.supabase.co";
  }
  return cleaned.replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const rawKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  const supabaseKey =
    rawKey && !rawKey.includes("TEMPEL")
      ? rawKey
      : "placeholder-anon-key-liman-pintar";

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // IMPORTANT: Strictly validate the JWT session via getUser() (never trust unverified getSession() on server)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // 1. Define Public and Static Bypass Paths
  const isPublicPath =
    pathname.startsWith("/login") ||
    pathname.startsWith("/verifikasi") ||
    pathname.startsWith("/api/verify") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js";

  // 2. Unauthenticated Users Guard: Any protected route MUST redirect 307 to /login
  if (!user) {
    if (!isPublicPath) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl, 307);
    }
    return supabaseResponse;
  }

  // 3. User is Authenticated: Resolve Role strictly from public.profiles database
  // (Zero Trust: Never rely on user_metadata or unverified JWT claims for role gating)
  let userRole: UserRole = "warga";

  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role) {
      userRole = profile.role as UserRole;
    }
  } catch {
    userRole = "warga";
  }

  const isWarga = userRole === "warga";
  const isPengurus = ["ketua_rt", "ketua_rw", "sekretaris", "bendahara", "admin"].includes(
    userRole
  );

  // 4. Role-Based Session Expiration Check (Anti-Manipulation Server Timestamp)
  // Strict Limit: warga max 2 hours (7.200.000 ms), non-warga/pengurus max 12 hours (43.200.000 ms)
  const maxSessionDurationMs = isWarga ? 2 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;

  // Resolve authentic server-verified login timestamp
  let loginTimestamp: number | null = null;
  if (user.last_sign_in_at) {
    loginTimestamp = new Date(user.last_sign_in_at).getTime();
  } else {
    const cookieLogin = request.cookies.get("liman_login_at")?.value;
    if (cookieLogin) {
      const parsed = parseInt(cookieLogin, 10);
      if (!isNaN(parsed)) loginTimestamp = parsed;
    }
  }

  const now = Date.now();
  const isSessionExpired = loginTimestamp ? now - loginTimestamp >= maxSessionDurationMs : false;

  if (isSessionExpired) {
    if (!isPublicPath) {
      const expiredLoginUrl = request.nextUrl.clone();
      expiredLoginUrl.pathname = "/login";
      expiredLoginUrl.search = "?reason=session_expired";

      const response = NextResponse.redirect(expiredLoginUrl, 307);

      // Clean up session and timeout cookies
      response.cookies.delete("liman_login_at");
      response.cookies.delete("liman_role");

      const allCookies = request.cookies.getAll();
      allCookies.forEach((c) => {
        if (c.name.includes("sb-") || c.name.includes("supabase")) {
          response.cookies.delete(c.name);
        }
      });

      return response;
    }
  }

  // 5. Authenticated users hitting /login should redirect to their home (unless session expired)
  if (pathname.startsWith("/login")) {
    if (isSessionExpired) {
      return supabaseResponse;
    }
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = isWarga ? "/beranda-warga" : "/";
    return NextResponse.redirect(homeUrl, 307);
  }

  // Ensure cookies exist if missing on active valid session
  if (loginTimestamp && !request.cookies.get("liman_login_at")) {
    supabaseResponse.cookies.set("liman_login_at", loginTimestamp.toString(), {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: isWarga ? 2 * 3600 : 12 * 3600,
    });
  }
  if (!request.cookies.get("liman_role")) {
    supabaseResponse.cookies.set("liman_role", userRole, {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: isWarga ? 2 * 3600 : 12 * 3600,
    });
  }

  // 5. Strict Role Isolation Guard:
  // If role === 'warga' attempts to visit pengurus-only admin routes,
  // immediately redirect (307) to /beranda-warga.
  const isPengurusOnlyRoute =
    pathname === "/" ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/warga-data") ||
    pathname.startsWith("/data-warga") ||
    pathname.startsWith("/pengaturan") ||
    pathname.startsWith("/hak-akses") ||
    (pathname.startsWith("/warga") && !pathname.startsWith("/beranda-warga")) ||
    (pathname.startsWith("/surat") && !pathname.includes("/cetak"));

  if (isWarga && isPengurusOnlyRoute) {
    const wargaUrl = request.nextUrl.clone();
    wargaUrl.pathname = "/beranda-warga";
    return NextResponse.redirect(wargaUrl, 307);
  }

  return supabaseResponse;
}
