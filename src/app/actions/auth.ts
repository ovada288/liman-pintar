"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { sendSecurityAlertEmail } from "@/lib/email/securityAlert";

export interface LoginActionResult {
  success: boolean;
  redirectUrl?: string;
  error?: string;
  isLocked?: boolean;
  lockedUntil?: string | null;
  attemptsRemaining?: number;
}

// In-memory fallback tracking for offline / development fallback when DB is unreachable
const memoryLockoutStore = new Map<
  string,
  { failed_attempts: number; locked_until: number | null }
>();

/**
 * Normalizes user identifier (Email or 16-digit NIK)
 */
function normalizeIdentifier(raw: string): { normalizedId: string; loginEmail: string } {
  const clean = raw.trim().toLowerCase();
  let email = clean;
  if (!email.includes("@")) {
    email = `${clean}@limanpintar.id`;
  }
  return { normalizedId: clean, loginEmail: email };
}

/**
 * Format WIB time string (HH:mm WIB)
 */
function formatTimeWIB(date: Date): string {
  return (
    date.toLocaleTimeString("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
    }) + " WIB"
  );
}

interface LockoutCheckInternal {
  isLocked: boolean;
  lockedUntil: Date | null;
  attemptsRemaining: number;
  failedAttempts: number;
}

export interface ResolvedUserIdentifiers {
  userId: string | null;
  email: string | null;
  nik: string | null;
  name: string;
  allIdentifiers: string[];
}

/**
 * Resolves the user's authentic registered identifiers (User ID, Email, NIK, and resident name)
 * via Supabase Service Role client to close cross-identifier bypass loops (Email vs NIK).
 */
export async function resolveUserIdentifiers(
  rawIdentifier: string,
  adminClient: any
): Promise<ResolvedUserIdentifiers> {
  const clean = rawIdentifier.trim().toLowerCase();
  const is16DigitNik = /^\d{16}$/.test(clean);
  const identifiersSet = new Set<string>();
  identifiersSet.add(clean);

  let userId: string | null = null;
  let email: string | null = null;
  let nik: string | null = null;
  let name = "Warga Lingkungan";

  try {
    if (is16DigitNik) {
      nik = clean;
      identifiersSet.add(`${clean}@limanpintar.id`);

      const { data: profile, error: profErr } = await adminClient
        .from("profiles")
        .select("id, nama_lengkap, nik")
        .eq("nik", clean)
        .maybeSingle();

      if (!profErr && profile?.id) {
        userId = profile.id;
        if (profile.nama_lengkap) name = profile.nama_lengkap;

        const { data: userData, error: userErr } = await adminClient.auth.admin.getUserById(
          profile.id
        );
        if (!userErr && userData?.user?.email) {
          const userEmail = (userData.user.email as string).toLowerCase();
          email = userEmail;
          identifiersSet.add(userEmail);
        }
      }
    } else {
      if (clean.includes("@")) {
        email = clean;
      }

      const nikFromEmailMatch = clean.match(/^(\d{16})@/);
      if (nikFromEmailMatch && nikFromEmailMatch[1]) {
        const extractedNik = nikFromEmailMatch[1];
        nik = extractedNik;
        identifiersSet.add(extractedNik);
      }

      // Check auth users list via Service Role
      const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });

      if (!listErr && listData?.users && listData.users.length > 0) {
        const found = listData.users.find(
          (u: any) =>
            u.email?.toLowerCase() === clean ||
            (nik && u.email?.toLowerCase().startsWith(nik))
        );

        if (found) {
          userId = found.id;
          if (found.email) {
            const foundEmail = (found.email as string).toLowerCase();
            email = foundEmail;
            identifiersSet.add(foundEmail);
          }

          const { data: profile } = await adminClient
            .from("profiles")
            .select("nama_lengkap, nik")
            .eq("id", found.id)
            .maybeSingle();

          if (profile) {
            if (profile.nama_lengkap) name = profile.nama_lengkap;
            if (profile.nik) {
              const profileNik = profile.nik as string;
              nik = profileNik;
              identifiersSet.add(profileNik);
              identifiersSet.add(`${profileNik}@limanpintar.id`);
            }
          }
        }
      }

      if (!nik && is16DigitNik) {
        nik = clean;
      }
    }
  } catch (lookupErr) {
    console.warn("Gagal me-resolve user cross-identifiers via Service Role:", lookupErr);
  }

  return {
    userId,
    email,
    nik,
    name,
    allIdentifiers: Array.from(identifiersSet),
  };
}

/**
 * Checks lockout status backed by PostgreSQL public.login_lockouts via Service Role
 * Cross-checks all linked identifiers (Email, NIK, User ID)
 */
async function checkLockoutStatus(
  normalizedId: string,
  adminClient: any,
  candidateIds?: string[],
  userId?: string | null
): Promise<LockoutCheckInternal> {
  const allIds = Array.from(new Set([normalizedId, ...(candidateIds || [])]));

  // 1. Try RPC check_login_lockout first
  try {
    const { data: rpcData, error: rpcErr } = await adminClient.rpc(
      "check_login_lockout",
      { p_identifier: normalizedId }
    );

    if (!rpcErr && rpcData && rpcData.length > 0) {
      const row = rpcData[0];
      if (row.is_locked && row.locked_until) {
        return {
          isLocked: true,
          lockedUntil: new Date(row.locked_until),
          attemptsRemaining: 0,
          failedAttempts: row.failed_attempts ?? 5,
        };
      }
      return {
        isLocked: false,
        lockedUntil: null,
        attemptsRemaining: row.attempts_remaining ?? 5,
        failedAttempts: row.failed_attempts ?? 0,
      };
    }
  } catch (err) {
    console.warn("check_login_lockout RPC error, using direct table fallback:", err);
  }

  // 2. Direct PostgreSQL table query on public.login_lockouts via Service Role
  try {
    let query = adminClient
      .from("login_lockouts")
      .select("*")
      .in("identifier", allIds);

    const { data: records, error: tblErr } = await query;

    if (!tblErr && records && records.length > 0) {
      // Find the most severe lock among any matching identifiers
      const activeLock = records.find(
        (r: any) => r.locked_until && new Date(r.locked_until).getTime() > Date.now()
      );

      if (activeLock) {
        return {
          isLocked: true,
          lockedUntil: new Date(activeLock.locked_until),
          attemptsRemaining: 0,
          failedAttempts: activeLock.failed_attempts || 5,
        };
      }

      const maxAttempts = Math.max(...records.map((r: any) => r.failed_attempts || 0));
      return {
        isLocked: false,
        lockedUntil: null,
        attemptsRemaining: Math.max(0, 5 - maxAttempts),
        failedAttempts: maxAttempts,
      };
    }
  } catch (err) {
    console.warn("login_lockouts table fallback error, using memory fallback:", err);
  }

  // 3. In-memory store fallback across all candidates
  for (const id of allIds) {
    const mem = memoryLockoutStore.get(id);
    if (mem && mem.locked_until && mem.locked_until > Date.now()) {
      return {
        isLocked: true,
        lockedUntil: new Date(mem.locked_until),
        attemptsRemaining: 0,
        failedAttempts: mem.failed_attempts,
      };
    }
  }

  const memAttempts = Math.max(0, ...allIds.map((id) => memoryLockoutStore.get(id)?.failed_attempts || 0));
  return {
    isLocked: false,
    lockedUntil: null,
    attemptsRemaining: Math.max(0, 5 - memAttempts),
    failedAttempts: memAttempts,
  };
}

interface RecordFailedResult {
  justLocked: boolean;
  lockedUntilDate: Date | null;
  attemptsRemaining: number;
  userEmail: string | null;
  userName: string | null;
}

/**
 * Records a failed attempt in public.login_lockouts via Service Role
 * Cross-locks both Email and NIK for the full 5 hours when lockout triggers.
 */
async function recordFailedAttempt(
  normalizedId: string,
  adminClient: any,
  candidateIds?: string[],
  userId?: string | null
): Promise<RecordFailedResult> {
  const allIds = Array.from(new Set([normalizedId, ...(candidateIds || [])]));

  // 1. Try RPC record_failed_login first
  try {
    const { data: recData, error: recErr } = await adminClient.rpc(
      "record_failed_login",
      { p_identifier: normalizedId }
    );

    if (!recErr && recData && recData.length > 0) {
      const rec = recData[0];
      const lockedDate = rec.locked_until ? new Date(rec.locked_until) : null;

      // If newly locked or actively locked, mirror to in-memory store for all candidates
      if (rec.just_locked || (lockedDate && lockedDate.getTime() > Date.now())) {
        for (const cid of allIds) {
          memoryLockoutStore.set(cid, {
            failed_attempts: 5,
            locked_until: lockedDate ? lockedDate.getTime() : null,
          });
        }
      }

      return {
        justLocked: !!rec.just_locked,
        lockedUntilDate: lockedDate,
        attemptsRemaining: rec.attempts_remaining ?? 0,
        userEmail: rec.user_email || null,
        userName: rec.user_name || null,
      };
    }
  } catch (err) {
    console.warn("record_failed_login RPC error, using direct table fallback:", err);
  }

  // 2. Direct PostgreSQL table fallback via Service Role
  try {
    const { data: existingRecords } = await adminClient
      .from("login_lockouts")
      .select("*")
      .in("identifier", allIds);

    const activeLock = existingRecords?.find(
      (r: any) => r.locked_until && new Date(r.locked_until).getTime() > Date.now()
    );

    if (activeLock) {
      return {
        justLocked: false,
        lockedUntilDate: new Date(activeLock.locked_until),
        attemptsRemaining: 0,
        userEmail: null,
        userName: null,
      };
    }

    const currentMaxAttempts = Math.max(
      0,
      ...(existingRecords?.map((r: any) =>
        r.locked_until && new Date(r.locked_until).getTime() <= Date.now() ? 0 : r.failed_attempts || 0
      ) || [0])
    );

    const nextAttempts = currentMaxAttempts + 1;
    let justLocked = false;
    let lockedUntilDate: Date | null = null;

    if (nextAttempts >= 5) {
      justLocked = true;
      lockedUntilDate = new Date(Date.now() + 5 * 60 * 60 * 1000); // 5 hours
    }

    // Upsert failure counter on primary identifier
    await adminClient.from("login_lockouts").upsert({
      identifier: normalizedId,
      user_id: userId || null,
      failed_attempts: nextAttempts,
      locked_until: lockedUntilDate ? lockedUntilDate.toISOString() : null,
      last_attempt_at: new Date().toISOString(),
    });

    // If locked, cross-lock all candidate identifiers
    if (justLocked) {
      for (const cid of allIds) {
        if (cid !== normalizedId) {
          await adminClient.from("login_lockouts").upsert({
            identifier: cid,
            user_id: userId || null,
            failed_attempts: nextAttempts,
            locked_until: lockedUntilDate ? lockedUntilDate.toISOString() : null,
            last_attempt_at: new Date().toISOString(),
          });
        }
      }

      try {
        await adminClient.from("audit_logs").insert({
          action: "ACCOUNT_LOCKED_5_HOURS",
          role: "system",
          target_table: "login_lockouts",
          target_id: normalizedId,
        });
      } catch {}
    }

    // Mirror to memory store
    for (const cid of allIds) {
      memoryLockoutStore.set(cid, {
        failed_attempts: nextAttempts,
        locked_until: lockedUntilDate ? lockedUntilDate.getTime() : null,
      });
    }

    return {
      justLocked,
      lockedUntilDate,
      attemptsRemaining: Math.max(0, 5 - nextAttempts),
      userEmail: null,
      userName: null,
    };
  } catch (err) {
    console.warn("Direct table record_failed_attempt error, using memory fallback:", err);
  }

  // 3. In-memory fallback
  let maxMemAttempts = 0;
  for (const cid of allIds) {
    const mem = memoryLockoutStore.get(cid);
    if (mem && mem.failed_attempts > maxMemAttempts) {
      maxMemAttempts = mem.failed_attempts;
    }
  }

  const nextAttempts = maxMemAttempts + 1;
  let justLocked = false;
  let lockedUntilDate: Date | null = null;

  if (nextAttempts >= 5) {
    justLocked = true;
    lockedUntilDate = new Date(Date.now() + 5 * 60 * 60 * 1000);
  }

  for (const cid of allIds) {
    memoryLockoutStore.set(cid, {
      failed_attempts: nextAttempts,
      locked_until: lockedUntilDate ? lockedUntilDate.getTime() : null,
    });
  }

  return {
    justLocked,
    lockedUntilDate,
    attemptsRemaining: Math.max(0, 5 - nextAttempts),
    userEmail: null,
    userName: null,
  };
}

/**
 * Resets lockout record in public.login_lockouts across all linked identifiers
 */
async function resetLockoutOnSuccess(
  normalizedId: string,
  adminClient: any,
  candidateIds?: string[]
): Promise<void> {
  const allIds = Array.from(new Set([normalizedId, ...(candidateIds || [])]));

  for (const cid of allIds) {
    memoryLockoutStore.delete(cid);
  }

  try {
    await adminClient.rpc("reset_login_lockout", { p_identifier: normalizedId });
  } catch {
    try {
      await adminClient.from("login_lockouts").delete().in("identifier", allIds);
    } catch (err) {
      console.warn("resetLockoutOnSuccess error:", err);
    }
  }
}

export interface AccountLockStatusResult {
  isLocked: boolean;
  lockedUntil: string | null;
  unlockTimeWIB: string | null;
  attemptsRemaining: number;
  error?: string | null;
}

/**
 * Lightweight Server Action to check active lockout for an identifier across linked Email & NIK.
 * Used on /login mount (F5) and onBlur.
 */
export async function checkAccountLockStatusAction(
  rawIdentifier: string
): Promise<AccountLockStatusResult> {
  if (!rawIdentifier || !rawIdentifier.trim()) {
    return {
      isLocked: false,
      lockedUntil: null,
      unlockTimeWIB: null,
      attemptsRemaining: 5,
    };
  }

  const adminClient = createAdminClient();
  const resolved = await resolveUserIdentifiers(rawIdentifier, adminClient);
  const { normalizedId } = normalizeIdentifier(rawIdentifier);
  const status = await checkLockoutStatus(
    normalizedId,
    adminClient,
    resolved.allIdentifiers,
    resolved.userId
  );

  if (status.isLocked && status.lockedUntil) {
    const timeWIB = formatTimeWIB(status.lockedUntil);
    return {
      isLocked: true,
      lockedUntil: status.lockedUntil.toISOString(),
      unlockTimeWIB: timeWIB,
      attemptsRemaining: 0,
      error: `Akun dikunci sementara selama 5 jam karena 5 kali percobaan masuk gagal. Silakan coba lagi pukul ${timeWIB} atau gunakan tombol Buka Kunci via Email.`,
    };
  }

  return {
    isLocked: false,
    lockedUntil: null,
    unlockTimeWIB: null,
    attemptsRemaining: status.attemptsRemaining,
  };
}

/**
 * Resolves the user's authentic registered email and name via Supabase Service Role client.
 * - If 16-digit NIK: queries public.profiles by NIK and fetches email via auth.admin.getUserById()
 * - If email: verifies user exists in auth.users via auth.admin.listUsers() and fetches resident name
 */
async function resolveRegisteredUser(
  rawIdentifier: string,
  adminClient: any
): Promise<{ email: string | null; name: string }> {
  const clean = rawIdentifier.trim();
  const is16DigitNik = /^\d{16}$/.test(clean);

  try {
    if (is16DigitNik) {
      // 1. Look up user id and name in public.profiles by 16-digit NIK
      const { data: profile, error: profErr } = await adminClient
        .from("profiles")
        .select("id, nama_lengkap")
        .eq("nik", clean)
        .maybeSingle();

      if (!profErr && profile?.id) {
        // Fetch real registered email from auth.users via Service Role admin API
        const { data: userData, error: userErr } = await adminClient.auth.admin.getUserById(
          profile.id
        );

        if (!userErr && userData?.user?.email) {
          return {
            email: userData.user.email,
            name: profile.nama_lengkap || "Warga Lingkungan",
          };
        }
      }
    } else {
      // 2. If identifier is an email, verify user exists in auth.users via listUsers()
      const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });

      if (!listErr && listData?.users && listData.users.length > 0) {
        const found = listData.users.find(
          (u: any) => u.email?.toLowerCase() === clean.toLowerCase()
        );

        if (found && found.email) {
          // Attempt to get friendly resident name from profiles
          const { data: profile } = await adminClient
            .from("profiles")
            .select("nama_lengkap")
            .eq("id", found.id)
            .maybeSingle();

          return {
            email: found.email,
            name:
              profile?.nama_lengkap ||
              found.user_metadata?.nama_lengkap ||
              found.user_metadata?.full_name ||
              "Warga Lingkungan",
          };
        }
      }
    }
  } catch (lookupErr) {
    console.warn("Gagal me-resolve email pengguna via Service Role:", lookupErr);
  }

  // Graceful fallback if user input is an email address format
  if (clean.includes("@")) {
    return { email: clean, name: "Warga Lingkungan" };
  }

  return { email: null, name: "Warga Lingkungan" };
}

/**
 * Server Action for Hardened Login with Brute-Force & 5-Hour Lockout Protection
 * Ensures cross-identifier lockouts (Email vs NIK) block both pathways seamlessly.
 */
export async function loginAction(formData: {
  identifier: string;
  password: string;
  role?: string;
  redirectPath?: string;
}): Promise<LoginActionResult> {
  const { identifier, password, role = "warga", redirectPath } = formData;

  if (!identifier || !password) {
    return {
      success: false,
      error: "Silakan masukkan email/NIK dan kata sandi Anda.",
    };
  }

  const { normalizedId, loginEmail } = normalizeIdentifier(identifier);
  const adminClient = createAdminClient();
  const resolved = await resolveUserIdentifiers(identifier, adminClient);
  const supabase = await createClient();

  // -------------------------------------------------------------
  // STEP A: Check if account is currently locked out across any linked identifier
  // -------------------------------------------------------------
  const lockStatus = await checkLockoutStatus(
    normalizedId,
    adminClient,
    resolved.allIdentifiers,
    resolved.userId
  );

  if (lockStatus.isLocked && lockStatus.lockedUntil) {
    const timeWIB = formatTimeWIB(lockStatus.lockedUntil);
    return {
      success: false,
      isLocked: true,
      lockedUntil: lockStatus.lockedUntil.toISOString(),
      attemptsRemaining: 0,
      error: `Akun dikunci sementara selama 5 jam karena 5 kali percobaan masuk gagal. Silakan coba lagi pukul ${timeWIB} atau gunakan tautan Lupa Kata Sandi / Buka Kunci via Email.`,
    };
  }

  // -------------------------------------------------------------
  // STEP B: Attempt Supabase Authentication
  // -------------------------------------------------------------
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: loginEmail,
    password: password,
  });

  // -------------------------------------------------------------
  // STEP C: Handle Failure (Increment Failure & Cross-Lockout Check)
  // -------------------------------------------------------------
  if (authError || !authData.user) {
    const rec = await recordFailedAttempt(
      normalizedId,
      adminClient,
      resolved.allIdentifiers,
      resolved.userId
    );
    const { justLocked, lockedUntilDate } = rec;
    const remainingAttempts = rec.attemptsRemaining;

    // STEP D: If 5th failure reached, immediately dispatch security alert email via Resend
    if (justLocked && lockedUntilDate) {
      const targetEmail = resolved.email || rec.userEmail || (loginEmail.includes("@") ? loginEmail : null);
      const targetName =
        resolved.name && resolved.name !== "Warga Lingkungan"
          ? resolved.name
          : rec.userName || "Warga Lingkungan";

      if (targetEmail && targetEmail.includes("@")) {
        await sendSecurityAlertEmail({
          toEmail: targetEmail,
          residentName: targetName,
          lockedUntil: lockedUntilDate,
          attemptCount: 5,
        });
      }

      const timeWIB = formatTimeWIB(lockedUntilDate);
      return {
        success: false,
        isLocked: true,
        lockedUntil: lockedUntilDate.toISOString(),
        attemptsRemaining: 0,
        error: `Akun dikunci sementara selama 5 jam karena 5 kali percobaan masuk gagal. Silakan coba lagi pukul ${timeWIB} atau gunakan tautan Lupa Kata Sandi / Buka Kunci via Email. Peringatan keamanan telah dikirimkan secara otomatis ke email terdaftar Anda.`,
      };
    }

    // Unified non-enumerating error message
    return {
      success: false,
      isLocked: false,
      attemptsRemaining: remainingAttempts,
      error: `Email/NIK atau kata sandi tidak sesuai, atau akun belum terdaftar/diverifikasi Pengurus RT. Sisa percobaan: ${remainingAttempts} dari 5.`,
    };
  }

  // -------------------------------------------------------------
  // STEP E: On Successful Authentication
  // -------------------------------------------------------------
  await resetLockoutOnSuccess(normalizedId, adminClient, resolved.allIdentifiers);

  // Determine verified user role strictly from public.profiles (Never trust user_metadata)
  const user = authData.user;
  let userRole = "warga";
  try {
    const { data: profile } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role) {
      userRole = profile.role;
    }
  } catch {
    userRole = "warga";
  }

  // Set anti-manipulation session timeout cookies (2 hours for warga, 12 hours for pengurus)
  try {
    const cookieStore = await cookies();
    const loginTimestamp = user.last_sign_in_at
      ? new Date(user.last_sign_in_at).getTime()
      : Date.now();
    const maxAgeSeconds = userRole === "warga" ? 2 * 60 * 60 : 12 * 60 * 60;

    cookieStore.set("liman_login_at", loginTimestamp.toString(), {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: maxAgeSeconds,
    });

    cookieStore.set("liman_role", userRole, {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: maxAgeSeconds,
    });
  } catch (cookieErr) {
    console.warn("Info pengaturan cookie sesi:", cookieErr);
  }

  const targetUrl =
    redirectPath && redirectPath.startsWith("/")
      ? redirectPath
      : userRole === "warga"
      ? "/beranda-warga"
      : "/";

  revalidatePath("/", "layout");

  return {
    success: true,
    redirectUrl: targetUrl,
  };
}

/**
 * Server Action for Requesting Password Reset / Account Unlock via Email
 */
export async function requestPasswordResetAction(emailOrNik: string): Promise<{
  success: boolean;
  message: string;
  error?: string;
}> {
  if (!emailOrNik || emailOrNik.trim() === "") {
    return {
      success: false,
      message: "Silakan masukkan alamat Email atau 16-digit NIK Anda.",
    };
  }

  const { normalizedId, loginEmail } = normalizeIdentifier(emailOrNik);
  const supabase = await createClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  try {
    const { error } = await supabase.auth.resetPasswordForEmail(loginEmail, {
      redirectTo: `${appUrl}/login?reset=success`,
    });

    if (error) {
      console.warn("Supabase resetPasswordForEmail warning:", error.message);
    }

    // Clear lockout in PostgreSQL via admin client across linked identifiers
    const adminClient = createAdminClient();
    const resolved = await resolveUserIdentifiers(emailOrNik, adminClient);
    await resetLockoutOnSuccess(normalizedId, adminClient, resolved.allIdentifiers);

    return {
      success: true,
      message: `Tautan pemulihan kata sandi dan pembukaan kunci telah dikirimkan ke email ${loginEmail}. Silakan periksa kotak masuk atau spam surel Anda.`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal memproses permohonan pemulihan.";
    return {
      success: false,
      message: msg,
    };
  }
}

/**
 * Server Action for Admin (Ketua RT / Sekretaris) to Manually Unlock Resident Account
 */
export async function adminUnlockAccountAction(
  targetIdentifier: string
): Promise<{ success: boolean; message: string; error?: string }> {
  if (!targetIdentifier || targetIdentifier.trim() === "") {
    return { success: false, message: "Identifier akun tidak valid." };
  }

  const { normalizedId } = normalizeIdentifier(targetIdentifier);
  const supabase = await createClient();

  try {
    // 1. Verify caller has admin/pengurus permissions strictly from public.profiles
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return {
        success: false,
        message: "Sesi pengurus telah kedaluwarsa. Silakan masuk kembali.",
      };
    }

    const { data: callerProfile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const callerRole = callerProfile?.role;
    if (!callerRole || !["ketua_rt", "ketua_rw", "sekretaris", "bendahara"].includes(callerRole)) {
      return {
        success: false,
        message: "Akses ditolak: Hanya Pengurus RT/RW yang berwenang membuka kunci akun warga.",
      };
    }

    // 2. Call admin RPC via admin client (using SUPABASE_SERVICE_ROLE_KEY) across linked identifiers
    const adminClient = createAdminClient();
    const resolved = await resolveUserIdentifiers(targetIdentifier, adminClient);
    const { error: rpcErr } = await adminClient.rpc("admin_unlock_resident_account", {
      p_identifier: normalizedId,
    });

    if (rpcErr) {
      // Direct table fallback with service role across all linked identifiers
      await adminClient
        .from("login_lockouts")
        .update({ failed_attempts: 0, locked_until: null, last_attempt_at: new Date().toISOString() })
        .in("identifier", resolved.allIdentifiers);
    }

    // Clear memory store for all resolved identifiers
    for (const cid of resolved.allIdentifiers) {
      memoryLockoutStore.delete(cid);
    }

    revalidatePath("/hak-akses");
    revalidatePath("/warga");

    return {
      success: true,
      message: `Kunci akun ${targetIdentifier} berhasil dibuka. Warga kini dapat mencoba masuk kembali.`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal membuka kunci akun.";
    return {
      success: false,
      message: msg,
    };
  }
}

/**
 * Server Action for Pengurus (Ketua RT / RW / Sekretaris / Admin) to Reset Resident Password to a Temporary Password
 */
export async function adminResetResidentPasswordAction(
  targetIdentifier: string,
  customTemporaryPassword?: string
): Promise<{ success: boolean; message: string; temporaryPassword?: string; error?: string }> {
  if (!targetIdentifier || targetIdentifier.trim() === "") {
    return { success: false, message: "Identifier akun warga tidak valid." };
  }

  const supabase = await createClient();

  try {
    // 1. Verify caller has admin/pengurus role
    const {
      data: { user: callerUser },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !callerUser) {
      return { success: false, message: "Sesi pengurus telah kedaluwarsa. Silakan masuk kembali." };
    }

    const { data: callerProfile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", callerUser.id)
      .maybeSingle();

    const callerRole = callerProfile?.role;
    if (!callerRole || !["ketua_rt", "ketua_rw", "sekretaris", "admin"].includes(callerRole)) {
      return {
        success: false,
        message: "Akses ditolak: Hanya Ketua RT/RW, Sekretaris, atau Admin yang dapat mengatur ulang kata sandi warga.",
      };
    }

    const adminClient = createAdminClient();
    const resolved = await resolveUserIdentifiers(targetIdentifier, adminClient);

    if (!resolved.userId) {
      return {
        success: false,
        message: `Akun warga dengan NIK/Email "${targetIdentifier}" tidak ditemukan di sistem.`,
      };
    }

    // Generate clean temporary password
    const temporaryPassword = customTemporaryPassword?.trim() || `Munjul${Math.floor(100000 + Math.random() * 900000)}!`;

    // 2. Update user password via Supabase Admin API
    const { error: updateAuthErr } = await adminClient.auth.admin.updateUserById(
      resolved.userId,
      { password: temporaryPassword }
    );

    if (updateAuthErr) {
      return {
        success: false,
        message: `Gagal memperbarui kata sandi: ${updateAuthErr.message}`,
      };
    }

    // 3. Reset any active lockout so the user can immediately log in
    await resetLockoutOnSuccess(resolved.userId, adminClient, resolved.allIdentifiers);

    // 4. Record audit log
    await adminClient.from("audit_logs").insert({
      user_id: callerUser.id,
      role: callerRole,
      action: "ADMIN_RESET_RESIDENT_PASSWORD",
      target_table: "profiles",
      target_id: resolved.userId,
      details: {
        target_identifier: targetIdentifier,
        resident_name: resolved.name,
      },
    });

    revalidatePath("/warga");
    revalidatePath("/hak-akses");

    return {
      success: true,
      temporaryPassword,
      message: `Kata sandi akun warga ${resolved.name} berhasil diatur ulang menjadi: ${temporaryPassword}`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal mengatur ulang kata sandi warga.";
    return {
      success: false,
      message: msg,
    };
  }
}

/**
 * Server Action for secure logout.
 * Calls supabase.auth.signOut() and clears all session cookies cleanly.
 */
export async function logoutAction() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch (error) {
    console.error("Gagal menjalankan logoutAction di server:", error);
  }

  try {
    const cookieStore = await cookies();
    cookieStore.delete("liman_login_at");
    cookieStore.delete("liman_role");
  } catch (cookieErr) {
    console.warn("Info pembersihan cookie sesi:", cookieErr);
  }

  revalidatePath("/", "layout");
  redirect("/login");
}
