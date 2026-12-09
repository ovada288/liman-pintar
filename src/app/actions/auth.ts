"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { sendSecurityAlertEmail } from "@/lib/email/securityAlert";
import { requireRole, ROLES_KUNCI_AKUN } from "@/lib/auth/guards";
import { generateTemporaryPassword, isStrongPassword, safeRedirectPath } from "@/lib/security";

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
 * Resolves the user's registered identifiers (User ID, Email, NIK, name) via the
 * service-role-only SQL function resolve_login_identifier (no listUsers() paging limit).
 * Identifiers that do not belong to a real account only carry what the caller typed.
 */
export async function resolveUserIdentifiers(
  rawIdentifier: string,
  adminClient: any
): Promise<ResolvedUserIdentifiers> {
  const clean = rawIdentifier.trim().toLowerCase().slice(0, 254);
  const identifiersSet = new Set<string>([clean]);

  let userId: string | null = null;
  let email: string | null = null;
  let nik: string | null = null;
  let name = "Warga Lingkungan";

  if (/^\d{16}$/.test(clean)) {
    nik = clean;
    identifiersSet.add(`${clean}@limanpintar.id`);
  } else if (clean.includes("@")) {
    email = clean;
    const nikFromEmail = clean.match(/^(\d{16})@/);
    if (nikFromEmail) {
      nik = nikFromEmail[1];
      identifiersSet.add(nikFromEmail[1]);
    }
  }

  try {
    const { data, error } = await adminClient.rpc("resolve_login_identifier", {
      p_identifier: clean,
    });
    const row = !error && Array.isArray(data) ? data[0] : null;
    if (row) {
      userId = row.user_id;
      if (row.email) {
        email = String(row.email).toLowerCase();
        identifiersSet.add(email);
      }
      if (row.nik) {
        nik = String(row.nik);
        identifiersSet.add(nik);
        identifiersSet.add(`${nik}@limanpintar.id`);
      }
      if (row.nama) name = row.nama;
    }
  } catch (lookupErr) {
    console.warn("Gagal me-resolve identitas pengguna via Service Role:", lookupErr);
  }

  return { userId, email, nik, name, allIdentifiers: Array.from(identifiersSet) };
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
 * Server Action for Hardened Login with Brute-Force & 5-Hour Lockout Protection
 * Ensures cross-identifier lockouts (Email vs NIK) block both pathways seamlessly.
 */
export async function loginAction(formData: {
  identifier: string;
  password: string;
  redirectPath?: string;
}): Promise<LoginActionResult> {
  const { identifier, password, redirectPath } = formData;

  if (!identifier || !password || identifier.length > 254 || password.length > 256) {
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
      error: `Akun dikunci sementara selama 5 jam karena 5 kali percobaan masuk gagal. Silakan coba lagi pukul ${timeWIB}, atau gunakan Lupa Kata Sandi (kunci terbuka setelah kata sandi diganti) / hubungi Pengurus RT.`,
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

    // STEP D: If 5th failure reached, dispatch security alert — ONLY to the registered
    // address of a real account (never to an address merely typed by the requester).
    if (justLocked && lockedUntilDate) {
      if (resolved.userId && resolved.email) {
        await sendSecurityAlertEmail({
          toEmail: resolved.email,
          residentName: resolved.name,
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
        error: `Akun dikunci sementara selama 5 jam karena 5 kali percobaan masuk gagal. Silakan coba lagi pukul ${timeWIB}, atau gunakan Lupa Kata Sandi (kunci terbuka setelah kata sandi diganti) / hubungi Pengurus RT.`,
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
    safeRedirectPath(redirectPath) ?? (userRole === "warga" ? "/beranda-warga" : "/");

  revalidatePath("/", "layout");

  return {
    success: true,
    redirectUrl: targetUrl,
  };
}

/**
 * Server Action for requesting a password-reset email.
 * NOTE: this does NOT clear any lockout. The lockout is cleared by a database trigger
 * only when the password is actually changed (see migration 005).
 * The response is identical whether or not the account exists (no enumeration).
 */
export async function requestPasswordResetAction(emailOrNik: string): Promise<{
  success: boolean;
  message: string;
  error?: string;
}> {
  if (!emailOrNik || emailOrNik.trim() === "" || emailOrNik.length > 254) {
    return {
      success: false,
      message: "Silakan masukkan alamat Email atau 16-digit NIK Anda.",
    };
  }

  const genericOk = {
    success: true,
    message:
      "Jika akun terdaftar, tautan pemulihan kata sandi telah dikirim ke email terdaftar. Periksa kotak masuk atau spam. Akun yang terkunci akan terbuka otomatis setelah kata sandi berhasil diganti.",
  };

  try {
    const adminClient = createAdminClient();
    const resolved = await resolveUserIdentifiers(emailOrNik, adminClient);

    // Only send to the address registered on a real account.
    if (!resolved.userId || !resolved.email) return genericOk;

    const supabase = await createClient();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL;
    const { error } = await supabase.auth.resetPasswordForEmail(resolved.email, {
      redirectTo: appUrl ? `${appUrl}/login?reset=success` : undefined,
    });
    if (error) console.warn("Supabase resetPasswordForEmail warning:", error.message);

    return genericOk;
  } catch (err: unknown) {
    console.warn("requestPasswordResetAction error:", err);
    return genericOk;
  }
}

/**
 * Server Action for Pengurus (Ketua RT/RW, Sekretaris, Admin) to manually unlock a resident account.
 */
export async function adminUnlockAccountAction(
  targetIdentifier: string
): Promise<{ success: boolean; message: string; error?: string }> {
  if (!targetIdentifier || targetIdentifier.trim() === "" || targetIdentifier.length > 254) {
    return { success: false, message: "Identifier akun tidak valid." };
  }

  const guard = await requireRole(
    ROLES_KUNCI_AKUN,
    "Akses ditolak: Hanya Ketua RT/RW, Sekretaris, atau Admin yang berwenang membuka kunci akun warga."
  );
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const { normalizedId } = normalizeIdentifier(targetIdentifier);
    const adminClient = createAdminClient();
    const resolved = await resolveUserIdentifiers(targetIdentifier, adminClient);

    const { error: rpcErr } = await adminClient.rpc("admin_unlock_resident_account", {
      p_identifier: normalizedId,
    });

    if (rpcErr) {
      await adminClient
        .from("login_lockouts")
        .update({ failed_attempts: 0, locked_until: null, last_attempt_at: new Date().toISOString() })
        .in("identifier", resolved.allIdentifiers);
    }

    for (const cid of resolved.allIdentifiers) {
      memoryLockoutStore.delete(cid);
    }

    await adminClient.from("audit_logs").insert({
      user_id: guard.user.id,
      role: guard.profile.role,
      action: "ADMIN_UNLOCK_RESIDENT_ACCOUNT",
      target_table: "login_lockouts",
      target_id: normalizedId,
    });

    revalidatePath("/hak-akses");
    revalidatePath("/warga");

    return {
      success: true,
      message: `Kunci akun ${targetIdentifier} berhasil dibuka. Warga kini dapat mencoba masuk kembali.`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal membuka kunci akun.";
    return { success: false, message: msg };
  }
}

/**
 * Server Action for Pengurus to reset a resident's password to a temporary one.
 * Only Ketua RT / Admin may reset a non-warga (pengurus) account; everyone else only warga.
 */
export async function adminResetResidentPasswordAction(
  targetIdentifier: string,
  customTemporaryPassword?: string
): Promise<{ success: boolean; message: string; temporaryPassword?: string; error?: string }> {
  if (!targetIdentifier || targetIdentifier.trim() === "" || targetIdentifier.length > 254) {
    return { success: false, message: "Identifier akun warga tidak valid." };
  }

  const guard = await requireRole(
    ROLES_KUNCI_AKUN,
    "Akses ditolak: Hanya Ketua RT/RW, Sekretaris, atau Admin yang dapat mengatur ulang kata sandi warga."
  );
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const adminClient = createAdminClient();
    const resolved = await resolveUserIdentifiers(targetIdentifier, adminClient);

    if (!resolved.userId) {
      return {
        success: false,
        message: `Akun warga dengan NIK/Email "${targetIdentifier}" tidak ditemukan di sistem.`,
      };
    }

    const { data: target } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", resolved.userId)
      .maybeSingle();

    if (!target) {
      return { success: false, message: "Profil akun target tidak ditemukan." };
    }
    const canResetPengurus = guard.profile.role === "ketua_rt" || guard.profile.role === "admin";
    if (target.role !== "warga" && !canResetPengurus) {
      return {
        success: false,
        message: "Akses ditolak: kata sandi akun Pengurus hanya dapat diatur ulang oleh Ketua RT atau Admin.",
      };
    }

    const custom = customTemporaryPassword?.trim();
    if (custom && !isStrongPassword(custom)) {
      return {
        success: false,
        message: "Kata sandi sementara minimal 10 karakter dan memuat huruf besar, huruf kecil, dan angka.",
      };
    }
    const temporaryPassword = custom || generateTemporaryPassword();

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

    // Lockout is cleared by the DB trigger on password change; also clear in-memory copies.
    for (const cid of resolved.allIdentifiers) memoryLockoutStore.delete(cid);

    await adminClient.from("audit_logs").insert({
      user_id: guard.user.id,
      role: guard.profile.role,
      action: "ADMIN_RESET_RESIDENT_PASSWORD",
      target_table: "profiles",
      target_id: resolved.userId,
      details: { target_identifier: targetIdentifier, resident_name: resolved.name },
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
    return { success: false, message: msg };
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
