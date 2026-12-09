import type { User } from "@supabase/supabase-js";
import { getCurrentUser } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/types/database";

export const ROLES_PENGURUS: readonly UserRole[] = ["ketua_rt", "ketua_rw", "sekretaris", "bendahara", "admin"];
export const ROLES_KEUANGAN: readonly UserRole[] = ["bendahara", "ketua_rt", "ketua_rw", "admin"];
export const ROLES_KUNCI_AKUN: readonly UserRole[] = ["ketua_rt", "ketua_rw", "sekretaris", "admin"];

export type GuardResult =
  | { ok: true; user: User; profile: Profile }
  | { ok: false; error: string };

/**
 * Pemeriksaan otorisasi server action: sesi valid (getUser), akun aktif, terverifikasi,
 * dan peran termasuk daftar. Peran selalu dibaca dari public.profiles, bukan dari klien.
 */
export async function requireRole(roles: readonly UserRole[], deniedMessage: string): Promise<GuardResult> {
  const { user, profile } = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi autentikasi tidak valid. Silakan login kembali." };
  if (
    !profile ||
    profile.is_active === false ||
    profile.status_verifikasi !== "terverifikasi" ||
    !roles.includes(profile.role)
  ) {
    return { ok: false, error: deniedMessage };
  }
  return { ok: true, user, profile };
}

/** Pengguna login & terverifikasi (peran apa pun). */
export async function requireVerifiedUser(deniedMessage: string): Promise<GuardResult> {
  return requireRole(["warga", ...ROLES_PENGURUS], deniedMessage);
}
